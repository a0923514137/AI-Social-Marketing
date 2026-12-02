import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {unseal} from "../../../server/security.mjs";
import {metaReplyProvider} from "../../../server/webhook-provider.mjs";
import {commentWithinExpiry} from "../../../server/webhook-delivery.mjs";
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
 const {platform,account_id,action}=await req.json();
 if(action==="verify_timestamps"){
 const samples=await db.rpc("app_timestamp_samples",{p_user:data.user.id});
 if(samples.error)throw Error("sample_read_failed");
 const results=await Promise.all(["facebook","instagram","threads"].map(async p=>{
 try{
 const s=samples.data?.find((x:any)=>x.platform===p);
 if(!s||!/^\d+(_\d+)?$/.test(s.comment_id))return {platform:p,status:"no_sample"};
 const scope={user_id:data.user.id,platform:p,account_id:s.account_id};
 const r=await db.rpc("app_read_social_credential",{p_user:scope.user_id,p_platform:p,p_account:s.account_id});
 if(r.error||!r.data?.length||r.data[0].key_version!=="v1")return {platform:p,status:"credential_unavailable"};
 const key=Uint8Array.from(atob(Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY")||""),c=>c.charCodeAt(0));
 const token=await unseal(r.data[0],scope,key);
 const time=await metaReplyProvider().commentTime(scope,{comment_id:s.comment_id},token);
 return {platform:p,status:typeof time==="string"&&Number.isFinite(Date.parse(time))?"PASS":"timestamp_unavailable",timestamp:time,within_expiry:commentWithinExpiry(time)};
 }catch{return {platform:p,status:"read_failed"};}
 }));
 return json({results});
 }
 if(action!==undefined)return json({error:"invalid_action"},400);
 if(!["facebook","instagram","threads"].includes(platform)||typeof account_id!=="string"||!/^\d{1,40}$/.test(account_id))return json({error:"invalid_account"},400);
 const scope={user_id:data.user.id,platform,account_id};
 const r=await db.rpc("app_read_social_credential",{p_user:scope.user_id,p_platform:platform,p_account:account_id});
 if(r.error)throw Error("database_error");if(!r.data?.length)return json({error:"account_unavailable"},403);
 const key=Uint8Array.from(atob(Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY")||""),c=>c.charCodeAt(0));
 if(r.data[0].key_version!=="v1")throw Error("key_version");
 const token=await unseal(r.data[0],scope,key);
 const version=Deno.env.get("META_GRAPH_VERSION")||"";if(!/^v\d+\.\d+$/.test(version))throw Error("version");
 const base=platform==="threads"?"https://graph.threads.net/v1.0/":"https://graph.facebook.com/"+version+"/";
 const path=platform==="threads"?account_id+"/threads":account_id+(platform==="facebook"?"/posts":"/media");
 const u=new URL(base+path);u.searchParams.set("fields",platform==="facebook"?"id,message,created_time,permalink_url":platform==="instagram"?"id,caption,timestamp,permalink":"id,text,timestamp,permalink");u.searchParams.set("limit","25");
 const res=await fetch(u,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(15000)});const body=await res.json();
 if(!res.ok||body.error||!Array.isArray(body.data)){console.warn("social_posts_provider_error",platform,res.status);return json({error:"provider_read_failed"},502);}
 const existing=await db.from("app_post_rules").select("post_id").eq("user_id",scope.user_id).eq("platform",platform).eq("account_id",account_id);
 if(existing.error)throw Error("existing_posts_failed");
 const seen=new Set(body.data.map((p:any)=>p.id));
 for(const id of new Set<string>((existing.data??[]).map((p:any)=>p.post_id))){
 if(seen.has(id)||!/^\d+(_\d+)?$/.test(id))continue;
 const direct=new URL(base+id);direct.searchParams.set("fields",platform==="facebook"?"id,created_time": "id,timestamp");
 const rr=await fetch(direct,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(15000)});
 const pp=await rr.json();if(rr.ok&&!pp.error&&pp.id===id)body.data.push(pp);
 }
 const rows=body.data.filter((p:any)=>typeof p.id==="string"&&Number.isFinite(Date.parse(p.created_time??p.timestamp??""))).map((p:any)=>({post_id:p.id,published_at:new Date(p.created_time??p.timestamp).toISOString()}));
 const saved=await db.rpc("app_store_post_dates",{p_user:scope.user_id,p_platform:platform,p_account:account_id,p_posts:rows});
 if(saved.error)throw Error("date_store_failed");
 const allowed=new Set(saved.data??[]);
 return json({posts:body.data.filter((p:any)=>allowed.has(p.id)).map((p:any)=>({id:p.id,text:String(p.message??p.caption??p.text??"").slice(0,300),time:p.created_time??p.timestamp??null})),has_more:!!body.paging?.next});
 }catch{return json({error:"post_read_unavailable"},503);}
});