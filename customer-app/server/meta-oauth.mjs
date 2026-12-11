// Meta adapters for FB Pages, linked IG professional accounts and Threads.
export function metaAdapter(platform,{id,secret,redirect,version,fetcher=fetch}){
 if(!["facebook","instagram","threads"].includes(platform)||!id||!secret||!redirect||!/^v\d+\.\d+$/.test(version))throw Error("provider_unconfigured");
 const threads=platform==="threads", graph=threads?"https://graph.threads.net":"https://graph.facebook.com/"+version;
 const scopes=threads?"threads_basic,threads_read_replies,threads_manage_replies,threads_content_publish":platform==="instagram"?"pages_show_list,pages_read_engagement,instagram_basic,instagram_manage_comments,pages_manage_metadata,instagram_manage_messages,pages_messaging":"pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_engagement,pages_manage_metadata,pages_messaging";
 async function request(url,params={},token,method="GET"){
 const u=new URL(url), options={method,redirect:"error",signal:AbortSignal.timeout(15000),headers:{Accept:"application/json"}};
 if(token)options.headers.Authorization="Bearer "+token;
 if(method==="POST") {options.body=new URLSearchParams(params);} else for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const r=await fetcher(u,options);const data=await r.json();if(!r.ok||data.error)throw Error("provider_request_failed");return data;
 }
 return {async subscribeAccount(account){
 if(threads)return {status:"unsupported_unverified"};
 const page=account.pageId;
 if(!/^\d+$/.test(page||""))throw Error("missing_page_id");
 const result=await request(graph+"/"+page+"/subscribed_apps",{subscribed_fields:"feed"},account.token,"POST");
 if(result.success!==true)throw Error("subscription_failed");
 return {status:platform==="facebook"?"subscribed":"page_subscribed_ig_unverified"};
 },authorizationUrl(state){const u=new URL(threads?"https://threads.net/oauth/authorize":"https://www.facebook.com/"+version+"/dialog/oauth");u.search=new URLSearchParams({client_id:id,redirect_uri:redirect,scope:scopes,response_type:"code",state});return u.href;},
 async exchangeAndVerify(code){
 const token=await request(graph+"/oauth/access_token",{client_id:id,client_secret:secret,redirect_uri:redirect,code,...(threads?{grant_type:"authorization_code"}:{})},undefined,threads?"POST":"GET");
 if(!token.access_token)throw Error("missing_token");
 const long=threads?await request(graph+"/access_token",{grant_type:"th_exchange_token",client_secret:secret,access_token:token.access_token}):null;
 const access=threads?long?.access_token:(await request(graph+"/oauth/access_token",{grant_type:"fb_exchange_token",client_id:id,client_secret:secret,fb_exchange_token:token.access_token})).access_token;
 if(!access)throw Error("missing_long_token");
 if(threads){const shortMe=await request(graph+"/v1.0/me",{fields:"id"},token.access_token);const me=await request(graph+"/v1.0/me",{fields:"id"},access);if(typeof me.id!=="string"||!/^\d+$/.test(me.id)||shortMe.id!==me.id)throw Error("identity_mismatch");return [{id:me.id,token:access}];}
 const pages=await request(graph+"/me/accounts",{fields:"id,access_token,tasks,instagram_business_account",limit:"100"},access);
 if(pages.paging?.next)throw Error("account_selection_required");
 return (pages.data||[]).filter(p=>p.access_token&&p.tasks?.some(t=>["MODERATE","MANAGE"].includes(t))&&(platform==="facebook"?p.id:p.instagram_business_account?.id)).map(p=>({id:String(platform==="facebook"?p.id:p.instagram_business_account.id),token:p.access_token,pageId:String(p.id)}));
 }};
}
