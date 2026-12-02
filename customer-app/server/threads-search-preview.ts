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
 const results=[];
 for(const keyword of ["AI","AI 自動化","海巡"]){
 try{
 const u=new URL("https://graph.threads.net/v1.0/keyword_search");u.search=new URLSearchParams({q:keyword,search_type:"RECENT",search_mode:"KEYWORD",fields:"id,text,username,timestamp,permalink,is_reply",limit:"50"});
 const res=await fetch(u,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(10000)});const b=await res.json();
 if(!res.ok||b.error||!Array.isArray(b.data)){results.push({keyword,http:res.status,error_code:b.error?.code??null,error_subcode:b.error?.error_subcode??null});continue;}
 const counts={raw:b.data.length,own:0,other:0,missing_author:0,invalid_id:0,invalid_time:0,older_than_24h:0,older_than_7d:0,replies:0,duplicate:0,eligible_24h:0,eligible_7d:0};const seen=new Set();const now=Date.now();
 for(const x of b.data){const author=typeof x.username==="string"?x.username.trim():"";if(!author)counts.missing_author++;else if(author.toLowerCase()===identity.username.toLowerCase())counts.own++;else counts.other++;
 const validId=typeof x.id==="string"&&/^\d+$/.test(x.id);if(!validId)counts.invalid_id++;const t=Date.parse(x.timestamp);if(!Number.isFinite(t))counts.invalid_time++;else{if(t<now-86400000)counts.older_than_24h++;if(t<now-604800000)counts.older_than_7d++;}
 if(x.is_reply===true)counts.replies++;const duplicate=seen.has(x.id);if(duplicate)counts.duplicate++;seen.add(x.id);
 if(author&&author.toLowerCase()!==identity.username.toLowerCase()&&validId&&Number.isFinite(t)&&t<=now&&!duplicate&&x.is_reply!==true){if(t>=now-86400000)counts.eligible_24h++;if(t>=now-604800000)counts.eligible_7d++;}
 }results.push({keyword,http:res.status,...counts,has_more:!!b.paging?.next});
 }catch{results.push({keyword,error:"request_failed"});}
 }
 return json({results,sent:0});
 }catch{return json({error:"search_unavailable"},503);}
});