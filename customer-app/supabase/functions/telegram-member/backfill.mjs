// Internal only: call after authenticating Telegram webhook and private chat.
// Preview scans past comments without replying; execute re-scans, keeps only
// the previewed comment ids, then replies sequentially via processComment so
// ledger claim, DM opt-in and expiry rules stay identical to live webhook.
import {fetchPostComments,planBackfill,executeBackfill,backfillLimit} from "../../../server/backfill.mjs";
import {processComment} from "../../../server/webhook-delivery.mjs";
import {metaReplyProvider} from "../../../server/webhook-provider.mjs";
import {webhookDb} from "../../../server/webhook-db.mjs";
import {withTimeout,DB_TIMEOUT_MS} from "../../../server/timeout.mjs";

export function telegramBackfill({db,owner,unseal,key,version,fetcher=fetch,sleep}){
 const rpc=async(name,args)=>{const r=await withTimeout(()=>db.rpc(name,args),DB_TIMEOUT_MS,"database");if(r.error)throw Error("database_error");return r.data;};
 async function context(actor,ruleRef){
  const user=await owner(actor);if(!user)throw Error("unbound");
  if(await rpc("app_active",{p_user:user,p_product:"social_auto"})!==true)throw Error("inactive");
  const q=await withTimeout(()=>db.from("app_post_rules").select("*")
   .eq("user_id",user).eq("platform",ruleRef.platform).eq("account_id",ruleRef.account_id)
   .eq("post_id",ruleRef.post_id).eq("keyword",ruleRef.keyword).eq("enabled",true).maybeSingle(),DB_TIMEOUT_MS,"database");
  if(q.error||!q.data)throw Error("rule_unavailable");
  const rule=q.data;
  const scope={user_id:user,platform:rule.platform,account_id:rule.account_id};
  const rows=await rpc("app_read_social_credential",{p_user:user,p_platform:rule.platform,p_account:rule.account_id});
  if(!rows?.length||rows[0].key_version!=="v1")throw Error("credential_unavailable");
  const token=await unseal(rows[0],scope,key);
  const provider=metaReplyProvider(fetcher);
  const identity=await provider.identity(scope,token);
  if(!identity||identity.id!==scope.account_id)throw Error("identity_unverified");
  const events=await fetchPostComments(scope,rule.post_id,token,{fetcher,version:version||"v22.0"});
  return {user,rule,scope,token,provider,identity,events};
 }
 // Exclude comments already in the reply ledger so preview only lists
 // still-pending ones. Requires migration
 // 20261216100000_backfill_replied_lookup.sql; if the RPC is not applied
 // yet, fall back to no exclusion (execution claim still prevents
 // duplicate replies) and flag it so preview can say so.
 async function planPending(user,rule,identity,events){
  const first=planBackfill(events,{rule,identity});
  if(!first.candidates.length)return {...first,repliedCheckUnavailable:false};
  let replied;
  try{
   replied=await rpc("app_replied_comment_ids",{p_user:user,p_platform:rule.platform,
    p_account:rule.account_id,p_comments:first.candidates.map(e=>e.comment_id)});
  }catch{return {...first,repliedCheckUnavailable:true};}
  const ids=(replied||[]).map(r=>typeof r==="string"?r:r?.comment_id).filter(Boolean);
  return {...planBackfill(events,{rule,identity,repliedIds:ids}),repliedCheckUnavailable:false};
 }
 return {
  async preview(actor,ruleRef){
   const {user,rule,identity,events}=await context(actor,ruleRef);
   const plan=await planPending(user,rule,identity,events);
   return {...plan,candidates:plan.candidates.map(e=>({comment_id:e.comment_id,author_username:e.author_username,text:e.text.slice(0,40)}))};
  },
  async execute(actor,ruleRef,commentIds,onProgress){
   const {user,rule,scope,token,provider,identity,events}=await context(actor,ruleRef);
   const allowed=new Set(commentIds);
   // Re-check the ledger at execute time: comments replied since preview
   // (live webhook or a previous batch) are dropped before processing,
   // so progress counts only real pending work.
   const plan=await planPending(user,rule,identity,events.filter(e=>allowed.has(e.comment_id)));
   const wdb=webhookDb(db,key);
   // Batch-shared context verified once in context(): processComment
   // skips per-comment owner/active/token/identity/rules/commentTime
   // lookups. Atomic claim still guards duplicates per comment.
   const prepared={scope,token,identity,rule};
   return executeBackfill(plan.candidates,{sleep,limit:backfillLimit(rule.platform),onProgress,
    processOne:(event)=>processComment(event,{db:wdb,provider,prepared})});
  }
 };
}
