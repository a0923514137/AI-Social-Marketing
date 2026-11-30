import { handleWebhook } from "./index.ts";
Deno.test("signed FB and IG webhook integration, mocked external services", async () => {
 const env: Record<string,string>={FB_APP_SECRET:"mock-secret",FB_PAGE_ID:"100",IG_BUSINESS_ACCOUNT_ID:"200",IG_USERNAME:"owner",SUPABASE_URL:"https://db.invalid",SUPABASE_SERVICE_ROLE_KEY:"mock",FB_PAGE_ACCESS_TOKEN:"mock",INSTAGRAM_ACCESS_TOKEN:"mock",SOCIAL_SEND_ENABLED:"true",SOCIAL_FB_SEND_ENABLED:"true",SOCIAL_IG_SEND_ENABLED:"true",SOCIAL_META_REPLY_MODE:"normal"};
 for(const [k,v] of Object.entries(env)) Deno.env.set(k,v);
 const activation=new Date(Date.now()-60000).toISOString();
 let enabled=true, sends=0, restricted=false; const claims=new Set<string>();
 const original=globalThis.fetch;
 const assert=(ok:boolean,label:string)=>{if(!ok)throw Error(label)};
 globalThis.fetch=async (input,init)=>{
  const u=new URL(String(input)); const body=init?.body;
  if(u.hostname==="db.invalid"){
   if(u.pathname.endsWith("/social_rules"))return Response.json([{keyword:"AI",reply_text:"hello",global:true,post_ids:[]}]);
   if(u.pathname.endsWith("/social_reply_switch")){if(init?.method==="PATCH"){enabled=false;return Response.json([{}]);}return Response.json([{enabled,activated_at:activation}]);}
   if(u.pathname.endsWith("/social_reserve_reply")){const x=JSON.parse(String(body));const k=x.p_platform+":"+x.p_comment;if(claims.has(k))return Response.json(false);claims.add(k);return Response.json(true);}
   if(u.pathname.endsWith("/r54_reply_claims"))return Response.json([{}]);
  }
  if(u.hostname==="graph.facebook.com"){
   if(init?.method==="POST"){sends++;assert(new URLSearchParams(String(body)).get("message")==="hello","reply body");if(restricted)return Response.json({error:{code:368}},{status:400});return Response.json({id:"999"});}
   return Response.json({id:u.pathname.split("/").pop(),timestamp:new Date(Date.now()-1000).toISOString()});
  }
  throw Error("unexpected mock request");
 };
 async function event(ig:boolean,id:string,message="AI",author="300",old=false){
  const value=ig?{id,text:message,media:{id:"201"},from:{id:author,username:author==="200"?"owner":"guest"}}:{item:"comment",verb:"add",comment_id:id,post_id:"100_101",message,from:{id:author},created_time:Math.floor(Date.now()/1000)-(old?120:2)};
  const raw=JSON.stringify({object:ig?"instagram":"page",entry:[{id:ig?"200":"100",changes:[{field:ig?"comments":"feed",value}]}]});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode("mock-secret"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const mac=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw));
  const sig=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join("");
  const response=await handleWebhook(new Request("https://mock.invalid",{method:"POST",headers:{"x-hub-signature-256":"sha256="+sig},body:raw}));
  assert(response.status===200,"webhook status");
 }
 try{
  await event(false,"100_1");assert(sends===1,"FB send");
  await event(true,"201");assert(sends===2,"IG send");
  await event(false,"100_1");assert(sends===2,"duplicate");
  await event(false,"100_2","other");assert(sends===2,"unmatched");
  await event(false,"100_3","AI","100");assert(sends===2,"FB self");
  await event(true,"202","AI","200");assert(sends===2,"IG self");
  await event(false,"100_4","AI","300",true);assert(sends===2,"historical");
  enabled=false;await event(false,"100_5");assert(sends===2,"DB off");enabled=true;
  Deno.env.delete("SOCIAL_META_REPLY_MODE");Deno.env.set("SOCIAL_FB_SINGLE_TEST_COMMENT_ID","100_6");
  await event(false,"100_7");assert(sends===2,"test non-target");
  await event(false,"100_6");assert(sends===3,"test target");
  Deno.env.set("SOCIAL_META_REPLY_MODE","normal");restricted=true;
  await event(false,"100_8");assert(sends===4&&!enabled,"restriction persists stop");
  await event(true,"203");assert(sends===4,"cross batch and platform stop");
 }finally{globalThis.fetch=original;for(const k of Object.keys(env))Deno.env.delete(k);Deno.env.delete("SOCIAL_FB_SINGLE_TEST_COMMENT_ID");}
});
