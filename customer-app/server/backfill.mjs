import {commentWithinExpiry} from "./webhook-delivery.mjs";
// Backfill: scan past comments on one post and reply to keyword matches that
// arrived before the rule existed. Safety rails: scan cap, execute cap,
// sequential rate limit, self exclusion, 3-month expiry, and the existing
// ledger claim inside processComment (already-replied comments are skipped
// as duplicates at execution time). Preview first, execute only on confirm.
export const BACKFILL_SCAN_LIMIT=50;
// Per-batch execute caps by platform. Threads replies cost a container
// create + status wait + publish each, so 20 in one batch can exceed the
// Edge Function wall clock; 8 keeps a batch well under it. FB/IG replies
// are a single POST, 20 is fine. Remainder stays for the next preview run.
export const BACKFILL_EXECUTE_LIMITS={threads:8,facebook:20,instagram:20};
export const BACKFILL_EXECUTE_LIMIT=20;
export const BACKFILL_DELAY_MS=3000;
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
export function planBackfill(events,{rule,identity,now=new Date()}={}){
 const keyword=typeof rule?.keyword==="string"?rule.keyword.trim().toLowerCase():"";
 const scanned=Math.min(events.length,BACKFILL_SCAN_LIMIT);
 const limit=backfillLimit(rule?.platform);
 const candidates=[];let skippedSelf=0,skippedExpired=0,unmatched=0,matched=0;
 for(const e of events.slice(0,BACKFILL_SCAN_LIMIT)){
  if(e.author_id&&identity?.id&&e.author_id===identity.id){skippedSelf++;continue;}
  if(["instagram","threads"].includes(e.platform)&&identity?.username&&e.author_username?.toLowerCase()===identity.username.toLowerCase()){skippedSelf++;continue;}
  if(!keyword||!e.text.toLowerCase().includes(keyword)){unmatched++;continue;}
  if(!commentWithinExpiry(e.comment_time,now)){skippedExpired++;continue;}
  matched++;
  if(candidates.length<limit)candidates.push(e);
 }
 // remaining = matched beyond this batch; user re-runs preview to continue.
 return {scanned,candidates,skippedSelf,skippedExpired,unmatched,limit,
  matched,remaining:matched-candidates.length,
  overLimit:Math.max(0,matched-limit)};
}
// Sequential execution with a fixed delay between replies. One failure never
// stops the batch; duplicate_or_inactive counts as skipped (already replied).
export async function executeBackfill(candidates,{processOne,sleep=(ms)=>new Promise(r=>setTimeout(r,ms)),delayMs=BACKFILL_DELAY_MS,limit=BACKFILL_EXECUTE_LIMIT,onProgress}={}){
 const batch=candidates.slice(0,limit);
 const result={attempted:batch.length,sent:0,skipped:0,failed:0};
 for(let i=0;i<batch.length;i++){
  if(i>0)await sleep(delayMs);
  let status;
  try{status=await processOne(batch[i]);}catch{status="failed";}
  if(status==="sent")result.sent++;
  else if(["duplicate_or_inactive","self","unmatched","comment_expired_or_unknown","inactive"].includes(status))result.skipped++;
  else result.failed++;
  // Progress every 5 processed; the caller sends the final summary, so a
  // progress ping on the very last item would duplicate it.
  if(onProgress&&(i+1)%5===0&&i+1<batch.length){
   try{await onProgress({done:i+1,total:batch.length,...result});}catch{}
  }
 }
 return result;
}
