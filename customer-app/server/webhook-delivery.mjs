import {matchMemberRule} from "./webhook-events.mjs";
// db.claim must atomically reserve the comment and recheck membership and rule.
// `prepared` (backfill batches) carries scope/token/identity/rule already
// verified once for the whole batch plus the comment_time from the scan,
// skipping 6 per-comment lookups (owner, active, token, identity, rules,
// commentTime). The atomic claim still rechecks membership/rule and
// prevents duplicates per comment, so safety rails are unchanged.
export async function processComment(event,{db,provider,prepared}){
 const usePrepared=prepared&&prepared.scope?.platform===event.platform
  &&prepared.scope?.account_id===event.account_id&&prepared.rule?.post_id===event.post_id
  &&prepared.token&&prepared.identity?.id===event.account_id;
 let scope,token,identity,rule,commentTime;
 if(usePrepared){
  ({scope,token,identity}=prepared);
  if(event.author_id===identity.id)return "self";
  rule=matchMemberRule(event,{user_id:scope.user_id,platform:scope.platform,account_id:scope.account_id},[prepared.rule],identity.username);
  if(!rule)return "unmatched";
  commentTime=event.comment_time??null;
 }else{
  const owner=await db.owner(event.platform,event.account_id);
  if(!owner||!await db.active(owner.user_id))return "inactive";
  scope={user_id:owner.user_id,platform:event.platform,account_id:event.account_id};
  token=await db.token(scope);if(!token)return "credential_unavailable";
  identity=await provider.identity(scope,token);
  if(!identity||identity.id!==scope.account_id)return "identity_unverified";
  if(event.author_id===identity.id)return "self";
  rule=matchMemberRule(event,owner,await db.rules(scope,event.post_id),identity.username);
  if(!rule)return "unmatched";
  commentTime=await provider.commentTime(scope,event,token).catch(()=>null);
 }
 if(!commentWithinExpiry(commentTime))return "comment_expired_or_unknown";
 const claim=await db.claim(scope,event,rule);if(!claim)return "duplicate_or_inactive";
 let outcome;
 try{outcome=await provider.reply(scope,event,rule.reply,token);}catch{outcome={status:"uncertain"};}
 if(!["sent","failed","uncertain"].includes(outcome?.status)||outcome.status==="sent"&&!outcome.id)outcome={status:"uncertain"};
 await db.finish(scope,event.comment_id,outcome);
 if(outcome.status==="sent")await sendPrivateReplyIfEnabled(scope,event,rule,token,{db,provider}).catch(()=>null);
 return outcome.status;
}
export async function replyMeta(scope,event,message,token,fetcher=fetch){
 if(!["facebook","instagram"].includes(scope.platform))throw Error("unsupported_platform");
 if(!/^\d+(_\d+)?$/.test(event.comment_id))throw Error("invalid_comment");
 const endpoint=scope.platform==="facebook"?"comments":"replies";
 const res=await fetcher("https://graph.facebook.com/v22.0/"+event.comment_id+"/"+endpoint,{method:"POST",headers:{Authorization:"Bearer "+token},body:new URLSearchParams({message}),redirect:"error",signal:AbortSignal.timeout(8000)});
 const data=await res.json().catch(()=>null);
 if(res.ok&&typeof data?.id==="string"&&data.id)return {status:"sent",id:data.id};
 return {status:res.status>=400&&res.status<500&&res.status!==429&&data?.error?"failed":"uncertain"};
}

export function commentWithinExpiry(value,now=new Date()){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(value))return false;
 const published=new Date(value);if(!Number.isFinite(+published)||published>now)return false;
 const expiry=new Date(published);const day=expiry.getUTCDate();expiry.setUTCDate(1);expiry.setUTCMonth(expiry.getUTCMonth()+3);
 const last=new Date(expiry);last.setUTCMonth(last.getUTCMonth()+1,0);
 expiry.setUTCDate(Math.min(day,last.getUTCDate()));
 return expiry>now;
}

// Private reply (DM): FB/IG only, one per comment, only when the rule opted in
// (dm_enabled). Content: rule.dm_message, falling back to the public reply text.
// Failures never change the public-reply outcome; dm outcome is recorded apart.
export function dmMessageForRule(rule){
 if(rule?.dm_enabled!==true)return null;
 const text=typeof rule.dm_message==="string"&&rule.dm_message.trim()?rule.dm_message:rule.reply;
 return typeof text==="string"&&text.trim()?text:null;
}
export async function sendPrivateReplyIfEnabled(scope,event,rule,token,{db,provider}){
 if(!["facebook","instagram"].includes(scope.platform))return "dm_unsupported";
 const message=dmMessageForRule(rule);if(!message)return "dm_disabled";
 if(typeof db.claimDm!=="function"||typeof provider.privateReply!=="function")return "dm_unavailable";
 let claimed;try{claimed=await db.claimDm(scope,event,rule);}catch{return "dm_unavailable";}
 if(!claimed)return "dm_duplicate";
 let outcome;
 try{outcome=await provider.privateReply(scope,event,message,token);}catch{outcome={status:"uncertain"};}
 if(!["sent","failed","uncertain"].includes(outcome?.status)||outcome.status==="sent"&&!outcome.id)outcome={status:"uncertain"};
 try{await db.finishDm(scope,event.comment_id,outcome);}catch{/* outcome stays pending in ledger */}
 return "dm_"+outcome.status;
}
export async function privateReplyMeta(scope,event,message,token,fetcher=fetch){
 if(!["facebook","instagram"].includes(scope.platform))throw Error("unsupported_platform");
 if(!/^\d+(_\d+)?$/.test(event.comment_id))throw Error("invalid_comment");
 // FB: POST /{page-id}/messages. IG via linked Page token: POST /me/messages
 // (me resolves to the Page). Both address the commenter by comment_id.
 const target=scope.platform==="facebook"?scope.account_id:"me";
 const res=await fetcher("https://graph.facebook.com/v22.0/"+target+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({recipient:{comment_id:event.comment_id},message:{text:message}}),redirect:"error",signal:AbortSignal.timeout(8000)});
 const data=await res.json().catch(()=>null);
 const id=data?.message_id||data?.id;
 if(res.ok&&typeof id==="string"&&id)return {status:"sent",id};
 return {status:res.status>=400&&res.status<500&&res.status!==429&&data?.error?"failed":"uncertain"};
}
