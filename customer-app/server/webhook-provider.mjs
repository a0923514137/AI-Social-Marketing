import {replyMeta} from "./webhook-delivery.mjs";
export function metaReplyProvider(fetcher=fetch){
 return {
 async identity(scope,token){
 if(!["facebook","instagram","threads"].includes(scope.platform)||!/^\d+$/.test(scope.account_id))return null;
 const fields=scope.platform==="facebook"?"id":"id,username";
 const r=await fetcher((scope.platform==="threads"?"https://graph.threads.net/v1.0/me":"https://graph.facebook.com/v22.0/"+scope.account_id)+"?fields="+fields,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});
 const d=await r.json();
 if(!r.ok||d.error||d.id!==scope.account_id)return null;
 if(scope.platform!=="facebook"&&!d.username)return null;
 return {id:d.id,username:d.username};
 },
 reply(scope,event,message,token){return scope.platform==="threads"?replyThreads(scope,event,message,token,fetcher):replyMeta(scope,event,message,token,fetcher);}
 };
}

export async function replyThreads(scope,event,message,token,fetcher=fetch){
 const call=async(path,params)=>{const r=await fetcher("https://graph.threads.net/v1.0/"+path+"?"+new URLSearchParams(params),{method:"POST",headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(10000)});return {r,d:await r.json().catch(()=>null)};};
 const a=await call("me/threads",{media_type:"TEXT",text:message,reply_to_id:event.comment_id});
 const failure=(x,stage)=>{console.log(JSON.stringify({event:"threads_reply_error",stage,http:x.r.status,code:typeof x.d?.error?.code==="number"?x.d.error.code:null,subcode:typeof x.d?.error?.error_subcode==="number"?x.d.error.error_subcode:null}));return {status:x.r.status>=400&&x.r.status<500&&x.r.status!==429&&x.d?.error?"failed":"uncertain"};};
 if(!a.r.ok||typeof a.d?.id!=="string"||!/^\d+$/.test(a.d.id))return failure(a,"create");
 const b=await call("me/threads_publish",{creation_id:a.d.id});
 return b.r.ok&&typeof b.d?.id==="string"&&b.d.id?{status:"sent",id:b.d.id}:failure(b,"publish");
}
