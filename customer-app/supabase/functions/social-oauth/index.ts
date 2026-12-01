import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {oauthFlow} from "../../../server/oauth-flow.mjs";
import {metaAdapter} from "../../../server/meta-oauth.mjs";
const env=(k:string)=>Deno.env.get(k)||"";
const site="https://a0923514137.github.io/AI-Social-Marketing/app/";
const origin=new URL(site).origin;
const base="https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-oauth";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 const url=new URL(req.url), callback=req.method==="GET";
 try{
 const platform=(url.pathname.endsWith("/threads")?"threads":url.searchParams.get("platform"))||"";
 if(!["facebook","instagram","threads"].includes(platform))return json({error:"invalid_platform"},400);
 const service=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
 const rpc=async(name:string,args:Record<string,unknown>)=>{const r=await service.rpc(name,args);if(r.error)throw Error("database_error");return r.data;};
 let userId="";
 if(!callback){
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return json({error:"forbidden"},403);
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return json({error:"unauthorized"},401);
 const r=await service.auth.getUser(token);if(r.error||!r.data.user)return json({error:"unauthorized"},401);userId=r.data.user.id;
 }
 const prefix=platform==="threads"?"THREADS":"META";
 const key=Uint8Array.from(atob(env("SOCIAL_TOKEN_ENCRYPTION_KEY")),c=>c.charCodeAt(0));
 if(key.length!==32)throw Error("unconfigured");
 const adapter=metaAdapter(platform,{id:env(prefix+"_APP_ID"),secret:env(prefix+"_APP_SECRET"),redirect:platform==="threads"?base+"/threads":base+"?platform="+platform,version:env("META_GRAPH_VERSION")});
 const flow=oauthFlow({key,providers:{[platform]:adapter},db:{
 active:async(u:string)=>await rpc("app_active",{p_user:u,p_product:"social_auto"})===true,
 storeState:async(r:unknown)=>rpc("app_store_oauth_state",{p_record:r}),
 consumeState:async(h:string,p:string)=>(await rpc("app_consume_oauth_state",{p_hash:h,p_platform:p}))?.[0],
 saveVerifiedAccounts:async(r:unknown)=>rpc("app_save_verified_accounts",{p_records:r})
 }});
 if(!callback)return json({url:await flow.start(userId,platform)});
 await flow.callback(platform,url.searchParams.get("state"),url.searchParams.get("code"));
 return Response.redirect(site+"?social=connected",303);
 }catch(e){const code=e instanceof Error?e.message:"unknown";console.warn("social_oauth_failure",JSON.stringify({platform:url.pathname.endsWith("/threads")?"threads":url.searchParams.get("platform"),stage:callback?"callback":"start",reason:["invalid_code","invalid_state","invalid_or_expired_authorization","provider_request_failed","identity_mismatch","missing_token","missing_long_token","no_verified_accounts","database_error","provider_unconfigured","unconfigured","membership_required"].includes(code)?code:"unexpected"}));return callback?Response.redirect(site+"?social=failed",303):json({error:"authorization_unavailable"},503);}
});
