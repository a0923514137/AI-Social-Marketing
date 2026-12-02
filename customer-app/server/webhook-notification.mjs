import {commentWithinExpiry} from "./webhook-delivery.mjs";
export async function notifyComment(event,{db,provider,claim,send}){
 const owner=await db.owner(event.platform,event.account_id);
 if(!owner||!await db.active(owner.user_id))return "inactive";
 const scope={user_id:owner.user_id,platform:event.platform,account_id:event.account_id};
 const token=await db.token(scope);if(!token)return "no_token";
 const identity=await provider.identity(scope,token);
 if(!identity||identity.id!==scope.account_id||event.author_id===identity.id)return "self_or_unknown";
 if(["instagram","threads"].includes(event.platform)&&(!identity.username||!event.author_username||identity.username.toLowerCase()===event.author_username.toLowerCase()))return "self_or_unknown";
 if(!commentWithinExpiry(await provider.commentTime(scope,event,token).catch(()=>null)))return "expired_or_unknown";
 const actor=await claim(scope,event);if(!actor)return "disabled_or_duplicate";
 const label={facebook:"🔵 Facebook",instagram:"🟣 Instagram",threads:"⚫ Threads"}[event.platform];
 await send(actor,label+"｜新留言\n\n"+event.text.slice(0,3000));
 return "sent";
}
