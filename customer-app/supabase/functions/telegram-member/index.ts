// Monthly Telegram gateway candidate. No personal bot credentials.
const base=Deno.env.get("SUPABASE_URL")!;
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const bot=Deno.env.get("APP_TELEGRAM_BOT_TOKEN")!;
const secret=Deno.env.get("APP_TELEGRAM_WEBHOOK_SECRET")!;
const username=Deno.env.get("APP_TELEGRAM_BOT_USERNAME")!;
const origin="https://a0923514137.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
async function rpc(name:string,args:unknown){const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify(args)});if(!r.ok)throw Error("rpc_failed");const body=await r.text();return body?JSON.parse(body):null;}
async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");}
const menu=[["新增關鍵字","修改回覆"],["刪除關鍵字","查看關鍵字"],["啟用自動回覆","暫停自動回覆"],["開啟留言通知","關閉留言通知"]];
async function send(chat:number,text:string){const r=await fetch("https://api.telegram.org/bot"+bot+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,text:text.slice(0,3900),reply_markup:{keyboard:menu.map(row=>row.map(text=>({text}))),resize_keyboard:true}})});if(!r.ok)throw Error("telegram_failed");}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return json({},405);
 try{
 if(new URL(req.url).searchParams.get("action")==="link"){
 if(!/^[A-Za-z0-9_]{5,32}$/.test(username||"")||!bot||!secret)return json({},503);
 const auth=req.headers.get("authorization")||"";
 const r=await fetch(base+"/auth/v1/user",{headers:{apikey:service,Authorization:auth}});
 if(!r.ok)return json({},401);
 const u=await r.json();if(!u.id)return json({},401);
 const code=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
 await rpc("app_telegram_issue_link",{p_user:u.id,p_hash:await hash(code)});
 return json({url:"https://t.me/"+username+"?start="+code});
 }
 if(!secret||!bot||req.headers.get("x-telegram-bot-api-secret-token")!==secret)return json({},403);
 const m=(await req.json()).message;
 if(!m||m.chat?.type!=="private"||m.from?.is_bot||m.chat.id!==m.from?.id||!Number.isSafeInteger(m.from.id)||typeof m.text!=="string")return json({ok:true});
 const actor=m.from.id,t=m.text.trim();
 if(/^\/start [a-f0-9]{48}$/.test(t)){const ok=await rpc("app_telegram_bind",{p_hash:await hash(t.slice(7)),p_actor:actor});await send(actor,ok?"綁定成功，請選擇功能。":"綁定失敗，請回網頁重新取得連結。");return json({ok:true});}
 if(!await rpc("app_telegram_owner",{p_actor:actor})){await send(actor,"請先在會員網頁綁定 Telegram，並確認會員有效。");return json({ok:true});}
 const actions:Record<string,string>={"查看關鍵字":"list","開啟留言通知":"notify_on","關閉留言通知":"notify_off","/list":"list","/posts":"posts"};
 if(actions[t]){const out=await rpc("app_telegram_manage",{p_actor:actor,p_action:actions[t]});await send(actor,Array.isArray(out)?(out.length?JSON.stringify(out,null,2):"目前無資料"):"設定已更新");return json({ok:true});}
 const hints:Record<string,string>={"新增關鍵字":"/add","修改回覆":"/edit","刪除關鍵字":"/delete","啟用自動回覆":"/on","暫停自動回覆":"/off"};
 if(hints[t]){await send(actor,hints[t]+" 平台 | 帳號ID | 貼文ID | 關鍵字"+(["新增關鍵字","修改回覆"].includes(t)?" | 回覆":"")+"\n使用 /posts 查看有效貼文。");return json({ok:true});}
 const match=/^\/(add|edit|delete|on|off)\s+([\s\S]+)$/.exec(t);
 if(match){const a=match[2].split("|").map((x:string)=>x.trim());const needs=["add","edit"].includes(match[1]);if(a.length!==(needs?5:4)){await send(actor,"格式錯誤，請重新選擇功能。");return json({ok:true});}const out=await rpc("app_telegram_manage",{p_actor:actor,p_action:match[1],p_platform:a[0],p_account:a[1],p_post:a[2],p_keyword:a[3],p_reply:a[4]??null});await send(actor,out.ok?"設定已更新":"未變更，請確認規則。");return json({ok:true});}
 await send(actor,"請選擇管理功能。");return json({ok:true});
 }catch{return json({error:"operation_failed"},500);}
});