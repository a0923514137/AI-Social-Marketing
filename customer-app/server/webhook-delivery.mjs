import {matchMemberRule} from "./webhook-events.mjs";
// db.claim must atomically reserve the comment and recheck membership and rule.
export async function processComment(event,{db,provider}){
 const owner=await db.owner(event.platform,event.account_id);
 if(!owner||!await db.active(owner.user_id))return "inactive";
 const scope={user_id:owner.user_id,platform:event.platform,account_id:event.account_id};
 const token=await db.token(scope);if(!token)return "credential_unavailable";
 const identity=await provider.identity(scope,token);
 if(!identity||identity.id!==scope.account_id)return "identity_unverified";
 if(event.author_id===identity.id)return "self";
 const rule=matchMemberRule(event,owner,await db.rules(scope,event.post_id),identity.username);
 if(!rule)return "unmatched";
 const commentTime=await provider.commentTime(scope,event,token).catch(()=>null);
 if(!commentWithinExpiry(commentTime))return "comment_expired_or_unknown";
 const claim=await db.claim(scope,event,rule);if(!claim)return "duplicate_or_inactive";
 let outcome;
 try{outcome=await provider.reply(scope,event,rule.reply,token);}catch{outcome={status:"uncertain"};}
 if(!["sent","failed","uncertain"].includes(outcome?.status)||outcome.status==="sent"&&!outcome.id)outcome={status:"uncertain"};
 await db.finish(scope,event.comment_id,outcome);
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
