import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createVipApi} from "./api.mjs";
import {createStore} from "./store.mjs";
import {readFinance} from "./finance-payload.mjs";
const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const origin="https://a0923514137.github.io";
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const admin=async(req:Request)=>{
 const auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer "))return false;
 const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:u,error:e}=await client.auth.getUser(auth.slice(7));
 if(e||!u.user)return false;
 const {data,error}=await db.from("arsenal_admins").select("user_id").eq("user_id",u.user.id).maybeSingle();
 return !error&&data?.user_id===u.user.id;
};
const api=createVipApi({store:createStore(db),admin,origin});
Deno.serve(async(req)=>{
 const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,content-type,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"};
 if(req.headers.get("origin")!==origin)return new Response(null,{status:403});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const u=new URL(req.url);
 u.pathname=u.pathname.replace(/^.*?\/vip-arsenal(?=\/|$)/,"");
 if(["/login","/resources","/admin/password"].includes(u.pathname))return Response.json({error:"legacy_password_disabled"},{status:410,headers:cors});
 if(["/admin/confirm-payment","/member/resources","/member/finance"].includes(u.pathname)){
 const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{...cors,"Cache-Control":"no-store"}});
 if(u.pathname==="/member/finance"&&req.method!=="POST")return respond({error:"unauthorized"},401);
 if(req.method!=="POST")return respond({error:"method"},405);
 try{
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 if(u.pathname==="/admin/confirm-payment"){
 if(!await admin(req))return respond({error:"forbidden"},403);
 const raw=await req.text();if(raw.length>4096)return respond({error:"invalid"},400);
 const b=JSON.parse(raw);
 if(!/^U[0-9a-f]{32}$/i.test(b.member||"")||! /^[A-Za-z0-9_]{1,40}$/.test(b.trade||"")||typeof b.paidAt!=="string"||!Number.isFinite(Date.parse(b.paidAt)))return respond({error:"invalid"},400);
 const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:authError}=await client.auth.getUser(token);
 if(authError||!identity.user)return respond({error:"forbidden"},403);
 const {data,error}=await db.rpc("arsenal_confirm_manual_payment",{p_member:b.member,p_trade:b.trade,p_paid_at:b.paidAt,p_admin:identity.user.id});
 if(error)return respond({error:"confirmation_failed"},409);
 return respond({result:data});
 }
 if(!/^[a-f0-9]{64}$/.test(token))return respond({error:"unauthorized"},401);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
 const now=new Date().toISOString();
 const {data:s,error:e}=await db.from("arsenal_line_sessions").select("line_user_id").eq("digest",digest).gt("expires_at",now).maybeSingle();
 if(e)return respond({error:"unavailable"},503);
 const owner=Deno.env.get("F16_TEST_LINE_USER_ID")||"";
 let isOwner=false;
 let paidUntil:string|null=null;
 if(!s){
 const {data:o,error:oe}=await db.from("arsenal_owner_sessions").select("line_user_id").eq("digest",digest).gt("expires_at",now).maybeSingle();
 if(oe)return respond({error:"unavailable"},503);
 if(!o)return respond({error:"unauthorized"},401);
 isOwner=/^U[0-9a-f]{32}$/i.test(owner)&&o.line_user_id===owner;
 if(!isOwner)return respond({error:"vip_required",memberLevel:"free"},403);
 }else{
 isOwner=/^U[0-9a-f]{32}$/i.test(owner)&&s.line_user_id===owner;
 if(!isOwner){
 const {data:r,error:re}=await db.rpc("v1216_arsenal_entitlement",{p_sub:s.line_user_id}).maybeSingle();
 if(re)return respond({error:"unavailable"},503);
 if(r?.member_level!=="vip")return respond({error:"vip_required",memberLevel:"free"},403);
 paidUntil=r.paid_until;
 }
 }
 if(u.pathname==="/member/finance"){
 const html=readFinance();
 if(html.byteLength!==78068)return respond({error:"finance_unavailable"},503);
 return new Response(html,{headers:{...cors,"Cache-Control":"private, no-store","Content-Type":"application/octet-stream","X-Content-Type-Options":"nosniff","Vary":"Origin, Authorization"}});
 }
 const {data:resources,error:rr}=await db.from("vip_resources").select("id,title,content,category").eq("published",true).order("title");
 if(rr)return respond({error:"unavailable"},503);
 return respond({memberLevel:"vip",paidUntil,permanentVip:isOwner,resources});
 }catch{return respond({error:"invalid"},400);}
 }
 const response=await api(new Request(u,req));
 const headers=new Headers(response.headers);
 for(const [k,v] of Object.entries(cors))headers.set(k,v);
 return new Response(response.body,{status:response.status,headers});
});
