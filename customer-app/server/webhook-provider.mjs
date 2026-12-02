import {replyMeta} from "./webhook-delivery.mjs";
export function metaReplyProvider(fetcher=fetch){
 return {
 async identity(scope,token){
 if(!["facebook","instagram"].includes(scope.platform)||!/^\d+$/.test(scope.account_id))return null;
 const fields=scope.platform==="instagram"?"id,username":"id";
 const r=await fetcher("https://graph.facebook.com/v22.0/"+scope.account_id+"?fields="+fields,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});
 const d=await r.json();
 if(!r.ok||d.error||d.id!==scope.account_id)return null;
 if(scope.platform==="instagram"&&!d.username)return null;
 return {id:d.id,username:d.username};
 },
 reply(scope,event,message,token){return replyMeta(scope,event,message,token,fetcher);}
 };
}
