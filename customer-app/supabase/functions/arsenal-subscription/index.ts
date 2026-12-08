import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {parseTestNotification} from "./test-notify.mjs";
import {testCheckout} from "./test-checkout.mjs";
import {createOrderService} from "./order.mjs";
import {createLineLogin} from "./line-login.mjs";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://a0923514137.github.io",redirectUri=origin+"/AI-Social-Marketing/app/vip/subscribe.html",channelId="2012904849";
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
const challenge=async(s:string)=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");

const enc=new TextEncoder();
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const liveConfig=()=>{const merchant=Deno.env.get("ARSENAL_LIVE_MERCHANT_ID")||"",key=Deno.env.get("ARSENAL_LIVE_HASH_KEY")||"",iv=Deno.env.get("ARSENAL_LIVE_HASH_IV")||"";if(!/^[A-Za-z0-9]{1,15}$/.test(merchant)||enc.encode(key).length!==32||enc.encode(iv).length!==16)throw Error("CONFIG");return {merchant,key,iv};};
const liveSha=async(c:ReturnType<typeof liveConfig>,s:string)=>(await hash("HashKey="+c.key+"&"+s+"&HashIV="+c.iv)).toUpperCase();
const aes=async(c:ReturnType<typeof liveConfig>)=>crypto.subtle.importKey("raw",enc.encode(c.key),"AES-CBC",false,["encrypt","decrypt"]);

Deno.serve(async(req)=>{
 const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
 if(new URL(req.url).pathname.endsWith("/notify")){
 if(req.method!=="POST")return new Response("METHOD",{status:405});
 try{
 const c=liveConfig();const raw=await req.text();if(raw.length>65536)throw Error("SIZE");
 const form=new URLSearchParams(raw),info=form.get("TradeInfo")||"",sha=form.get("TradeSha")||"";
 if(form.getAll("TradeInfo").length!==1||form.getAll("TradeSha").length!==1||form.get("MerchantID")!==c.merchant||! /^(?:[a-fA-F0-9]{32})+$/.test(info)||await liveSha(c,info)!==sha)throw Error("SIGNATURE");
 const bytes=Uint8Array.from(info.match(/../g)!,x=>parseInt(x,16));
 const j=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-CBC",iv:enc.encode(c.iv)},await aes(c),bytes)));
 const r=j.Result;
 if(j.Status!=="SUCCESS")return new Response("SUCCESS");
 if(!r||r.MerchantID!==c.merchant||Number(r.Amt)!==60||r.PaymentType!=="CREDIT"||!/^M[a-f0-9]{28}$/.test(r.MerchantOrderNo)||! /^[A-Za-z0-9_]{1,40}$/.test(r.TradeNo)||! /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.PayTime))throw Error("RESULT");
 const paid=new Date(r.PayTime.replace(" ","T")+"+08:00").toISOString();
 const {data:o,error:e}=await db.from("arsenal_mpg_orders").select("created_at,provider_trade_no,paid_at").eq("merchant_order_no",r.MerchantOrderNo).maybeSingle();
 if(e)return new Response("RETRY",{status:503});
 if(!o||Date.parse(paid)<Date.parse(o.created_at)-300000||Date.parse(paid)>Date.now()+300000)throw Error("ORDER");
 if(o.provider_trade_no){if(o.provider_trade_no!==r.TradeNo||Date.parse(o.paid_at)!==Date.parse(paid))throw Error("CONFLICT");return new Response("SUCCESS");}
 const {data:u,error}=await db.from("arsenal_mpg_orders").update({provider_trade_no:r.TradeNo,paid_at:paid}).eq("merchant_order_no",r.MerchantOrderNo).is("provider_trade_no",null).select("merchant_order_no").maybeSingle();
 if(error||!u)return new Response("RETRY",{status:503});
 return new Response("SUCCESS");
 }catch{return new Response("REJECTED",{status:400});}
 }
 if(new URL(req.url).pathname.endsWith("/test-notify")){
 if(req.method!=="POST")return new Response("METHOD_NOT_ALLOWED",{status:405});
 try{
 if(!(req.headers.get("content-type")||"").startsWith("application/x-www-form-urlencoded"))return new Response("INVALID_TYPE",{status:415});
 const raw=await req.text();if(raw.length>65536)return new Response("INVALID_SIZE",{status:400});
 const form=new URLSearchParams(raw);if(form.getAll("Period").length!==1)return new Response("INVALID_NOTIFICATION",{status:400});
 const n=parseTestNotification(form.get("Period"),{mode:"test",merchant:Deno.env.get("ARSENAL_TEST_MERCHANT_ID"),key:Deno.env.get("ARSENAL_TEST_HASH_KEY"),iv:Deno.env.get("ARSENAL_TEST_HASH_IV")});
 const {data:o,error:e}=await db.from("arsenal_test_orders").select("id,created_at,checkout_issued_at,status").eq("merchant_order_no",n.order).maybeSingle();
 if(e)throw Error("LOOKUP_FAILED");
 if(!o||!o.checkout_issued_at||!["pending","test_completed"].includes(o.status)||Date.parse(n.paidAt)<Date.parse(o.created_at)-300000)return new Response("ORDER_MISMATCH",{status:400});
 const {error}=await db.from("arsenal_test_notifications").upsert({order_id:o.id,trade_no:n.trade,period_no:n.period,paid_at:n.paidAt,amount:n.amount},{onConflict:"order_id,trade_no,period_no,paid_at",ignoreDuplicates:true});
 if(error)throw Error("INBOX_FAILED");
 return new Response("SUCCESS",{status:200});
 }catch{return new Response("NOTIFICATION_REJECTED",{status:400});}
 }
 if(req.headers.get("origin")!==origin)return reply({error:"ORIGIN_DENIED"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 const secret=Deno.env.get("ARSENAL_LINE_CHANNEL_SECRET");
 if(!secret)return reply({error:"LOGIN_NOT_CONFIGURED"},503);
 try{
 const raw=await req.text();if(raw.length>8192)return reply({error:"INVALID_REQUEST"},400);
 const b=JSON.parse(raw);
 if(b.action==="transfer-report"||b.action==="transfer-status"){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 if(!/^[a-f0-9]{64}$/.test(token))return reply({error:"AUTH_REQUIRED"},401);
 const {data:s,error:sessionError}=await db.from("arsenal_line_sessions").select("line_user_id").eq("digest",await hash(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(sessionError)return reply({error:"SESSION_FAILED"},503);
 if(!s)return reply({error:"AUTH_REQUIRED"},401);
 if(Object.keys(b).some(k=>k!=="action"))return reply({error:"INVALID_REQUEST"},400);
 const fields="id,amount,status,created_at";
 if(b.action==="transfer-report"){
 const {data:r,error:e}=await db.from("arsenal_transfer_reports").insert({line_user_id:s.line_user_id,amount:60}).select(fields).single();
 if(!e)return reply({report:r,duplicate:false});
 if(e.code!=="23505")return reply({error:"REPORT_FAILED"},503);
 }
 const {data:r,error:e}=await db.from("arsenal_transfer_reports").select(fields).eq("line_user_id",s.line_user_id).eq("status","pending").maybeSingle();
 if(e)return reply({error:"REPORT_FAILED"},503);
 if(!r&&b.action==="transfer-report")return reply({error:"REPORT_STATE_CHANGED"},409);
 return reply({report:r,duplicate:b.action==="transfer-report"});
 }
 if(b.action==="live-checkout"){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 if(!/^[a-f0-9]{64}$/.test(token))return reply({error:"AUTH_REQUIRED"},401);
 const {data:s,error}=await db.from("arsenal_line_sessions").select("line_user_id").eq("digest",await hash(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(error||!s)return reply({error:"AUTH_REQUIRED"},401);
 const c=liveConfig();
 if(typeof b.email!=="string"||b.email.length>50||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email))return reply({error:"INVALID_EMAIL"},400);
 const order="M"+random().slice(0,28);
 const params=new URLSearchParams({MerchantID:c.merchant,Version:"2.0",RespondType:"JSON",TimeStamp:String(Math.floor(Date.now()/1000)),MerchantOrderNo:order,Amt:"60",ItemDesc:"AI 軍火庫 VIP 30天",Email:b.email,LoginType:"0",CREDIT:"1",InstFlag:"0",WEBATM:"0",VACC:"0",CVS:"0",BARCODE:"0",NotifyURL:Deno.env.get("SUPABASE_URL")+"/functions/v1/arsenal-subscription/notify",ClientBackURL:redirectUri});
 const info=hex(await crypto.subtle.encrypt({name:"AES-CBC",iv:enc.encode(c.iv)},await aes(c),enc.encode(params.toString())));
 const {error:insertError}=await db.from("arsenal_mpg_orders").insert({merchant_order_no:order,line_user_id:s.line_user_id});
 if(insertError)return reply({error:"ORDER_FAILED"},503);
 return reply({action:"https://core.newebpay.com/MPG/mpg_gateway",amount:60,fields:{MerchantID:c.merchant,Version:"2.0",TradeInfo:info,TradeSha:await liveSha(c,info)}});
 }
 if(b.action==="order"||b.action==="checkout"){
 if(Deno.env.get("ARSENAL_TEST_ORDER_ENABLED")!=="true")return reply({error:"PAYMENT_DISABLED"},403);
 const order=createOrderService({hash,random,findSession:async(digest:string)=>{const {data,error}=await db.from("arsenal_line_sessions").select("line_user_id,expires_at").eq("digest",digest).gt("expires_at",new Date().toISOString()).maybeSingle();if(error)throw Error("SESSION_FAILED");return data?{...data,kind:"member"}:null;},findOpenOrder:async(sub:string)=>{const {data,error}=await db.from("arsenal_test_orders").select("merchant_order_no,status").eq("line_user_id",sub).eq("status","pending").maybeSingle();if(error)throw error;return data;},insertOrder:async(row:unknown)=>{const {error}=await db.from("arsenal_test_orders").insert({...row as Record<string,unknown>,merchant_order_no:String((row as Record<string,unknown>).merchant_order_no).replace(/^A/,"T")});if(error)throw error;}});
 if(b.action==="checkout"&& (Deno.env.get("ARSENAL_TEST_CHECKOUT_ENABLED")!=="true"||typeof b.email!=="string"||b.email.length>50||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)))return reply({error:"CHECKOUT_DISABLED_OR_INVALID_EMAIL"},403);
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 const result=await order(token);const sandbox={...result,order:result.order.replace(/^A/,"T"),environment:"test"};
 if(b.action==="checkout"){
 const payload=testCheckout({mode:"test",merchant:Deno.env.get("ARSENAL_TEST_MERCHANT_ID"),key:Deno.env.get("ARSENAL_TEST_HASH_KEY"),iv:Deno.env.get("ARSENAL_TEST_HASH_IV")},sandbox,b.email);
 const {data,error}=await db.rpc("arsenal_claim_test_checkout",{p_digest:await hash(token),p_order:sandbox.order});
 if(error)throw Error("CHECKOUT_CLAIM_FAILED");
 if(data!==true)return reply({error:"ORDER_REQUIRES_RECONCILIATION"},409);
 return reply(payload);
 }
 return reply(sandbox);
 }
 if(b.action==="start"){
 if(typeof b.verifier!=="string"||! /^[A-Za-z0-9_-]{43,128}$/.test(b.verifier))return reply({error:"INVALID_VERIFIER"},400);
 const state=random(),nonce=random();
 const {error}=await db.from("arsenal_oauth_states").insert({state_digest:await hash(state),verifier_digest:await hash(b.verifier),nonce,expires_at:new Date(Date.now()+600000).toISOString()});
 if(error)throw Error("STATE_STORAGE_FAILED");
 const url="https://access.line.me/oauth2/v2.1/authorize?"+new URLSearchParams({response_type:"code",client_id:channelId,redirect_uri:redirectUri,state,nonce,scope:"openid profile",code_challenge:await challenge(b.verifier),code_challenge_method:"S256"});
 return reply({url});
 }
 if(b.action==="callback"){
 const login=createLineLogin({channelId,secret,redirectUri,lookup:async(sub:string)=>{const owner=Deno.env.get("F16_TEST_LINE_USER_ID");if(owner&&/^U[0-9a-f]{32}$/i.test(owner)&&sub===owner)return true;const {data,error}=await db.rpc("v35_register_trial",{p_sub:sub});if(error)throw Error("LOOKUP_FAILED");return data===true;},consumeState:async(state:string,verifier:string)=>{const {data,error}=await db.rpc("arsenal_consume_oauth_state",{p_state:await hash(state),p_verifier:await hash(verifier)});if(error)throw Error("STATE_FAILED");return data;},issueSession:async(sub:string)=>{const session=random();const owner=Deno.env.get("F16_TEST_LINE_USER_ID");const table=owner&&sub===owner?"arsenal_owner_sessions":"arsenal_line_sessions";const {error}=await db.from(table).insert({digest:await hash(session),line_user_id:sub,expires_at:new Date(Date.now()+3600000).toISOString()});if(error)throw Error("SESSION_FAILED");
 const pushToken=Deno.env.get("ARSENAL_LINE_PUSH_TOKEN");
 if(pushToken&&Deno.env.get("ARSENAL_LOGIN_NOTIFY_ENABLED")==="true"){
 try{
 let level=table==="arsenal_owner_sessions"&&owner&&sub===owner?"管理員｜永久 VIP":"免費會員";
 if(table==="arsenal_line_sessions"){
 const {data:entitlement,error:entitlementError}=await db.rpc("v1216_arsenal_entitlement",{p_sub:sub}).maybeSingle();
 if(entitlementError)throw Error("LEVEL_LOOKUP_FAILED");
 if(entitlement?.member_level==="vip")level="VIP 會員";
 }
 const response=await fetch("https://api.line.me/v2/bot/message/push",{method:"POST",redirect:"error",signal:AbortSignal.timeout(4000),headers:{Authorization:"Bearer "+pushToken,"Content-Type":"application/json","X-Line-Retry-Key":crypto.randomUUID()},body:JSON.stringify({to:sub,messages:[{type:"text",text:"軍火庫會員登入成功\n目前等級："+level+"\nhttps://a0923514137.github.io/AI-Social-Marketing/app/vip/"}]})});
 console.info("arsenal_login_notify",response.status);
 }catch{console.warn("arsenal_login_notify_failed");}
 }
 return session;}});
 return reply(await login(b));
 }
 return reply({error:"PAYMENT_DISABLED"},403);
 }catch(e){const allowed=["INVALID_CALLBACK","INVALID_STATE","TOKEN_EXCHANGE_FAILED","ID_TOKEN_REQUIRED","ID_TOKEN_INVALID","IDENTITY_INVALID","MEMBER_NOT_FOUND","LOOKUP_FAILED","STATE_FAILED","SESSION_FAILED","STATE_STORAGE_FAILED"];const reason=e instanceof Error&&allowed.includes(e.message)?e.message:"LOGIN_FAILED";console.warn("arsenal_login_failure",reason);return reply({error:reason},403);}
});