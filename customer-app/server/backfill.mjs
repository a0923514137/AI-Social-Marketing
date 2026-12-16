import {commentWithinExpiry} from "./webhook-delivery.mjs";
import {withTimeout} from "./timeout.mjs";
// Backfill: scan past comments on one post and reply to keyword matches that
// arrived before the rule existed. Safety rails: scan cap, execute cap,
// sequential rate limit, self exclusion, 3-month expiry, and the existing
// ledger claim inside processComment (already-replied comments are skipped
// as duplicates at execution time). Preview first, execute only on confirm.
export const BACKFILL_SCAN_LIMIT=50;
// Per-batch SENT caps by platform (only replies actually sent count).
// Already-replied comments are skipped fast by the ledger claim and do
// not consume the cap or the delay, so one preview can list all 50 hits
// and a mostly-skipped batch finishes in one confirmation. Threads
// replies cost a container create + status wait + publish each, so 8
// sent keeps a batch well under the Edge Function wall clock; FB/IG
// replies are a single POST, 20 sent is fine.
export const BACKFILL_EXECUTE_LIMITS={threads:8,facebook:20,instagram:20};
export const BACKFILL_EXECUTE_LIMIT=20;
// Spacing after an actual send. 1s (was 3s): the platform reply quotas
// (Threads 1000/24h) are far above batch sizes, and users reported the
// old pacing felt slower than replying by hand.
export const BACKFILL_DELAY_MS=1000;
// Total execution time budget, safely under the 150s Edge Function wall
// clock. Checked before each comment; leftover hits stay for next run.
export const BACKFILL_TIME_BUDGET_MS=110000;
// Per-comment deadline. A single hung DB/API request must not stall the
// batch past the budget: the budget check only runs between comments, so
// without this one stuck await meant no progress and no completion
// message at all (observed 2026-12-16: 25 pending, silent for 25 min).
// 45s covers a slow Threads container poll (~30s worst case) plus calls;
// the effective deadline is also capped by the remaining budget.
export const BACKFILL_ITEM_TIMEOUT_MS=45000;
export function backfillLimit(platform){return BACKFILL_EXECUTE_LIMITS[platform]??BACKFILL_EXECUTE_LIMIT;}

const FIELDS={
 facebook:"id,message,created_time,from,parent",
 instagram:"id,text,timestamp,username,from,parent_id",
 threads:"id,text,timestamp,username,replied_to,is_reply_owned_by_me"
};
// Read permissions already granted by existing scopes:
// FB pages_read_user_content, IG instagram_manage_comments,
// Threads threads_read_replies. No new scope needed.
export async function fetchPostComments(scope,postId,token,{fetcher=fetch,version="v22.0",limit=BACKFILL_SCAN_LIMIT}={}){
 if(!["facebook","instagram","threads"].includes(scope.platform))throw Error("unsupported_platform");
 if(!/^\d+(_\d+)?$/.test(postId))throw Error("invalid_post");
 const base=scope.platform==="threads"?"https://graph.threads.net/v1.0/":"https://graph.facebook.com/"+version+"/";
 const edge=scope.platform==="threads"?"replies":"comments";
 const u=new URL(base+postId+"/"+edge);
 u.searchParams.set("fields",FIELDS[scope.platform]);
 u.searchParams.set("limit",String(Math.min(limit,BACKFILL_SCAN_LIMIT)));
 const r=await fetcher(u,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(15000)});
 const body=await r.json().catch(()=>null);
 if(!r.ok||body?.error||!Array.isArray(body?.data))throw Error("comment_read_failed");
 return body.data.slice(0,BACKFILL_SCAN_LIMIT).map(c=>normalize(scope,postId,c)).filter(Boolean);
}
function normalize(scope,postId,c){
 if(!c||typeof c.id!=="string"||!/^\d+(_\d+)?$/.test(c.id))return null;
 const text=c.message??c.text;
 if(typeof text!=="string"||!text.trim())return null;
 // Direct comments only: skip nested replies, mirroring webhook ingress.
 if(scope.platform==="facebook"&&c.parent?.id&&c.parent.id!==postId)return null;
 if(scope.platform==="instagram"&&c.parent_id)return null;
 if(scope.platform==="threads"&&(c.is_reply_owned_by_me===true||(c.replied_to?.id&&c.replied_to.id!==postId)))return null;
 return {platform:scope.platform,account_id:scope.account_id,post_id:postId,comment_id:c.id,
  author_id:typeof c.from?.id==="string"?c.from.id:null,
  author_username:c.username??c.from?.username??null,
  comment_time:c.created_time??c.timestamp??null,text};
}
export function planBackfill(events,{rule,identity,now=new Date(),repliedIds}={}){
 const keyword=typeof rule?.keyword==="string"?rule.keyword.trim().toLowerCase():"";
 const scanned=Math.min(events.length,BACKFILL_SCAN_LIMIT);
 const limit=backfillLimit(rule?.platform);
 const replied=repliedIds instanceof Set?repliedIds:new Set(repliedIds||[]);
 const candidates=[];let skippedSelf=0,skippedExpired=0,unmatched=0,matched=0,excludedReplied=0;
 for(const e of events.slice(0,BACKFILL_SCAN_LIMIT)){
  if(e.author_id&&identity?.id&&e.author_id===identity.id){skippedSelf++;continue;}
  if(["instagram","threads"].includes(e.platform)&&identity?.username&&e.author_username?.toLowerCase()===identity.username.toLowerCase()){skippedSelf++;continue;}
  if(!keyword||!e.text.toLowerCase().includes(keyword)){unmatched++;continue;}
  if(!commentWithinExpiry(e.comment_time,now)){skippedExpired++;continue;}
  matched++;
  // Already in the reply ledger (claimed/sent by live webhook or an
  // earlier backfill): exclude from preview so re-scans only list the
  // still-pending comments instead of the same full hit list every time.
  if(replied.has(e.comment_id)){excludedReplied++;continue;}
  candidates.push(e);
 }
 // All matched hits (up to the 50 scan cap) are listed and confirmed at
 // once. `limit` is the sent cap enforced during execution, not a
 // preview cap; execution reports how many were left unprocessed.
 return {scanned,candidates,skippedSelf,skippedExpired,unmatched,limit,
  matched,excludedReplied,pending:candidates.length,remaining:0,
  overLimit:Math.max(0,candidates.length-limit)};
}
// Sequential execution. Only replies actually sent count toward `limit`
// and incur the delay: skipped (already replied / self / expired) items
// are fast ledger checks, so a batch of mostly skips runs straight
// through all 50 hits in one confirmation. Stops when the sent cap, the
// total time budget, or a per-comment timeout is hit; unprocessed hits
// are reported as `remaining` for the next preview run. One ordinary
// failure never stops the batch, but a timeout does: the underlying
// request may still land server-side, and continuing blind risks piling
// onto a wedged connection. The ledger claim keeps a re-run duplicate-
// free either way. Heartbeat: onProgress fires before the first comment
// and after every comment (callers throttle user-facing sends); a hung
// progress send is itself time-boxed so it cannot stall the batch.
export async function executeBackfill(candidates,{processOne,sleep=(ms)=>new Promise(r=>setTimeout(r,ms)),delayMs=BACKFILL_DELAY_MS,limit=BACKFILL_EXECUTE_LIMIT,timeBudgetMs=BACKFILL_TIME_BUDGET_MS,itemTimeoutMs=BACKFILL_ITEM_TIMEOUT_MS,progressTimeoutMs=8000,now=Date.now,onProgress}={}){
 const batch=candidates.slice(0,BACKFILL_SCAN_LIMIT);
 const start=now();
 const result={attempted:0,sent:0,skipped:0,failed:0,remaining:0,stoppedReason:null,failureReasons:{},lastError:null};
 const heartbeat=async(phase)=>{
  if(!onProgress)return;
  try{await withTimeout(()=>onProgress({phase,done:result.attempted,total:batch.length,...result}),progressTimeoutMs,"progress");}catch{}
 };
 const noteFailure=(reason)=>{
  const key=/^[a-z0-9_]+$/.test(reason||"")?reason:"error";
  result.failureReasons[key]=(result.failureReasons[key]||0)+1;
  result.lastError=key;
 };
 await heartbeat("start");
 for(let i=0;i<batch.length;i++){
  if(result.sent>=limit){result.stoppedReason="sent_limit";break;}
  const elapsed=now()-start;
  if(elapsed>=timeBudgetMs){result.stoppedReason="time_budget";break;}
  let status,timedOut=false;
  try{
   status=await withTimeout(()=>processOne(batch[i]),
    Math.max(1,Math.min(itemTimeoutMs,timeBudgetMs-elapsed)),"item");
  }catch(e){
   status="failed";
   timedOut=String(e?.message||"").endsWith("_timeout");
   noteFailure(e?.message);
  }
  result.attempted++;
  if(status==="sent")result.sent++;
  else if(["duplicate_or_inactive","self","unmatched","comment_expired_or_unknown","inactive"].includes(status))result.skipped++;
  else{result.failed++;if(status!=="failed")noteFailure(status);}
  await heartbeat("item");
  if(timedOut){result.stoppedReason="item_timeout";break;}
  // Rate-limit spacing only after an actual send, and only when more
  // sends may follow; never sleep past the budget.
  if(status==="sent"&&result.sent<limit&&i+1<batch.length)
   await sleep(Math.min(delayMs,Math.max(0,timeBudgetMs-(now()-start))));
 }
 result.remaining=batch.length-result.attempted;
 if(!result.stoppedReason&&result.remaining>0)result.stoppedReason="sent_limit";
 return result;
}
