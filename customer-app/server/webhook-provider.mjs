import {replyMeta,privateReplyMeta} from "./webhook-delivery.mjs";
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
 async commentTime(scope,event,token){
 if(!["facebook","instagram","threads"].includes(scope.platform)||!/^\d+(_\d+)?$/.test(event.comment_id))return null;
 const base=scope.platform==="threads"?"https://graph.threads.net/v1.0/":"https://graph.facebook.com/v22.0/";
 const field=scope.platform==="facebook"?"created_time":"timestamp";
 const r=await fetcher(base+event.comment_id+"?fields=id,"+field,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});
 const d=await r.json();
 return r.ok&&!d.error&&d.id===event.comment_id&&typeof d[field]==="string"?d[field]:null;
 },
 reply(scope,event,message,token){return scope.platform==="threads"?replyThreads(scope,event,message,token,fetcher):replyMeta(scope,event,message,token,fetcher);},
 privateReply(scope,event,message,token){return privateReplyMeta(scope,event,message,token,fetcher);}
 };
}

// Container status poll schedule (ms between checks). First check at
// 0.5s (was 2s) and shorter early intervals: text containers are
// usually FINISHED quickly, so most replies save ~1.5-4.5s of pure
// waiting. Cumulative checks at 0.5/1.5/3.5/7.5/15.5/30.5s.
export const THREADS_CONTAINER_POLL_MS=[500,1000,2000,4000,8000,15000];
export async function replyThreads(scope,event,message,token,fetcher=fetch,sleep=(ms)=>new Promise(r=>setTimeout(r,ms))){
 const call=async(path,params)=>{const r=await fetcher("https://graph.threads.net/v1.0/"+path+"?"+new URLSearchParams(params),{method:"POST",headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(10000)});return {r,d:await r.json().catch(()=>null)};};
 const a=await call("me/threads",{media_type:"TEXT",text:message,reply_to_id:event.comment_id});
 const failure=(x,stage)=>{console.log(JSON.stringify({event:"threads_reply_error",stage,http:x.r.status,code:typeof x.d?.error?.code==="number"?x.d.error.code:null,subcode:typeof x.d?.error?.error_subcode==="number"?x.d.error.error_subcode:null}));return {status:x.r.status>=400&&x.r.status<500&&x.r.status!==429&&x.d?.error?"failed":"uncertain"};};
 if(!a.r.ok||typeof a.d?.id!=="string"||!/^\d+$/.test(a.d.id))return failure(a,"create");
 for(const delay of THREADS_CONTAINER_POLL_MS){
 await sleep(delay);
 const s=await fetcher("https://graph.threads.net/v1.0/"+a.d.id+"?fields=status",{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});
 const state=await s.json().catch(()=>null);
 if(!s.ok||!state?.status)continue;
 if(state.status==="PUBLISHED")return {status:"uncertain"};
 if(["ERROR","EXPIRED"].includes(state.status))return {status:"failed"};
 if(state.status!=="FINISHED")continue;
 const b=await call("me/threads_publish",{creation_id:a.d.id});
 if(b.r.ok&&typeof b.d?.id==="string"&&b.d.id)return {status:"sent",id:b.d.id};
 if(b.r.status===400&&b.d?.error?.code===24&&b.d?.error?.error_subcode===4279009){failure(b,"publish");continue;}
 return failure(b,"publish");
 }
 console.log(JSON.stringify({event:"threads_reply_error",stage:"container_wait_exhausted"}));
 return {status:"uncertain"};
}
