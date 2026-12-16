import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {verifyWebhook,parseMetaComments,parseThreadsComments} from "./webhook-events.mjs";
import {processComment,replyMeta} from "./webhook-delivery.mjs";
import {metaReplyProvider} from "./webhook-provider.mjs";
import {notifyComment} from "./webhook-notification.mjs";
import {webhookDb} from "./webhook-db.mjs";
const env=(k:string)=>Deno.env.get(k)||"";
const respond=(s:string,status=200)=>new Response(s,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain"}});
Deno.serve(async req=>{
 if(req.method==="GET"){const p=new URL(req.url).searchParams;const token=env("SOCIAL_WEBHOOK_VERIFY_TOKEN");return token&&p.get("hub.mode")==="subscribe"&&p.get("hub.verify_token")===token&&p.get("hub.challenge")?respond(p.get("hub.challenge")!):respond("verification_failed",403);}
 if(req.method!=="POST")return respond("method_not_allowed",405);
 try{
 const raw=await req.arrayBuffer();if(raw.byteLength>1048576)return respond("payload_too_large",413);
 const sig=req.headers.get("x-hub-signature-256");
 const threads=await verifyWebhook(raw,sig,env("THREADS_APP_SECRET"));
 const meta=await verifyWebhook(raw,sig,env("META_APP_SECRET"));
 if(!threads&&!meta)return respond("invalid_signature",403);
 const body=JSON.parse(new TextDecoder().decode(raw));const isThreads=threads&&(!meta||!["page","instagram"].includes(body.object));
 const events=isThreads?parseThreadsComments(body):meta?parseMetaComments(body):[];
 console.log(JSON.stringify({event:"member_webhook_received",object:isThreads?"threads":body.object,eligible:events.length,fields:isThreads?(Array.isArray(body.values)?body.values:[body.values]).map((x:any)=>x?.field==="replies"?"replies":"other"):undefined}));
 if(!events.length)return respond("EVENT_RECEIVED");
 const client=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
 const key=Uint8Array.from(atob(env("SOCIAL_TOKEN_ENCRYPTION_KEY")),c=>c.charCodeAt(0));
 const db=webhookDb(client,key),provider=metaReplyProvider();
 const task=async()=>{for(const event of events){try{const outcome=await processComment(event,{db,provider});console.log(JSON.stringify({event:"member_reply_result",platform:event.platform,outcome}));}catch{console.log(JSON.stringify({event:"member_reply_result",platform:event.platform,outcome:"processing_error"}));}}};
 EdgeRuntime.waitUntil(task());
 const bot=env("APP_TELEGRAM_BOT_TOKEN");
 if(bot)EdgeRuntime.waitUntil((async()=>{for(const event of events){try{await notifyComment(event,{db,provider,claim:async(s:any,e:any)=>{const q=client.rpc("app_telegram_claim_notification",{p_user:s.user_id,p_platform:s.platform,p_account:s.account_id,p_comment:e.comment_id});const r=await (q.abortSignal?q.abortSignal(AbortSignal.timeout(8000)):q);if(r.error)throw Error("notification_claim");return r.data;},send:async(actor:number,text:string)=>{const r=await fetch("https://api.telegram.org/bot"+bot+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:actor,text}),signal:AbortSignal.timeout(8000),redirect:"error"});if(!r.ok)throw Error("notification_send");}});}catch{console.log(JSON.stringify({event:"member_notification_error",platform:event.platform}));}}})());
 return respond("EVENT_RECEIVED");
 }catch{return respond("invalid_event",400);}
});