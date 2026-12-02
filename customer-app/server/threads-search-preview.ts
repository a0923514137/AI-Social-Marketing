import {searchThreads} from "./threads-search.mjs";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {unseal} from "./security.mjs";
const origin="https://a0923514137.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,content-type,apikey,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Content-Type":"application/json"};
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return json({error:"forbidden"},403);
 try{
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
 const jwt=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!jwt)return json({error:"unauthorized"},401);
 const {data,error}=await db.auth.getUser(jwt);if(error||!data.user)return json({error:"unauthorized"},401);
 const {account_id}=await req.json();const platform="threads";
 if(!["facebook","instagram","threads"].includes(platform)||typeof account_id!=="string"||!/^\d{1,40}$/.test(account_id))return json({error:"invalid_account"},400);
 const scope={user_id:data.user.id,platform,account_id};
 const r=await db.rpc("app_read_social_credential",{p_user:scope.user_id,p_platform:platform,p_account:account_id});
 if(r.error)throw Error("database_error");if(!r.data?.length)return json({error:"account_unavailable"},403);
 const key=Uint8Array.from(atob(Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY")||""),c=>c.charCodeAt(0));
 if(r.data[0].key_version!=="v1")throw Error("key_version");
 const token=await unseal(r.data[0],scope,key);
 const me=await fetch("https://graph.threads.net/v1.0/me?fields=id,username",{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(10000)});const identity=await me.json();if(!me.ok||identity.id!==account_id||!identity.username)return json({error:"identity_unverified"},502);
 const until=Math.floor(Date.now()/1000),since=until-86400;
 const results=[];
 for(const keyword of ["AI 自動化","海巡"]){try{const posts=await searchThreads({token,keyword,since,until,ownUsername:identity.username});results.push({keyword,status:"ok",other_posts:posts.length,posts:posts.slice(0,5)});}catch(e){results.push({keyword,status:"failed",reason:e instanceof Error&&/^threads_search_http_\d+$/.test(e.message)?e.message:"search_failed"});}}
 return json({results,sent:0});
 }catch{return json({error:"search_unavailable"},503);}
});