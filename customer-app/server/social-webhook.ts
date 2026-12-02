import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {verifyWebhook,parseMetaComments} from "./webhook-events.mjs";
import {processComment,replyMeta} from "./webhook-delivery.mjs";
import {metaReplyProvider} from "./webhook-provider.mjs";
import {webhookDb} from "./webhook-db.mjs";
const env=(k:string)=>Deno.env.get(k)||"";
const respond=(s:string,status=200)=>new Response(s,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain"}});
Deno.serve(async req=>{
 if(req.method==="GET"){const p=new URL(req.url).searchParams;const token=env("SOCIAL_WEBHOOK_VERIFY_TOKEN");return token&&p.get("hub.mode")==="subscribe"&&p.get("hub.verify_token")===token&&p.get("hub.challenge")?respond(p.get("hub.challenge")!):respond("verification_failed",403);}
 if(req.method!=="POST")return respond("method_not_allowed",405);
 try{
 const raw=await req.arrayBuffer();if(raw.byteLength>1048576)return respond("payload_too_large",413);
 if(!await verifyWebhook(raw,req.headers.get("x-hub-signature-256"),env("META_APP_SECRET")))return respond("invalid_signature",403);
 const body=JSON.parse(new TextDecoder().decode(raw));const events=parseMetaComments(body);
 // Receive-only entrypoint remains unchanged until scoped live validation.
 console.log(JSON.stringify({event:"member_webhook_received",object:body.object,eligible:events.length}));
 return respond("EVENT_RECEIVED");
 }catch{return respond("invalid_event",400);}
});