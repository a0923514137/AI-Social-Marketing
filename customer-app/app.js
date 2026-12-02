import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import {mountAdmin} from "./admin.mjs";
import {login,loadMembership,membership} from "./member.mjs";
import {listAccounts,listRules,saveRule} from "./post-rules.mjs";

const $=id=>document.getElementById(id), status=t=>{$("detail").textContent=t;};
const client=createClient("https://kxwqhuaiplclueehyxdz.supabase.co","sb_publishable_iBPK7inIpaSIw71cPB14Ug_AwCxzz8X",{auth:{flowType:"pkce",detectSessionInUrl:true}});
const tg=document.createElement("button");tg.type="button";tg.textContent="綁定 Telegram 管理機器人";tg.hidden=true;$("connect").after(tg);
async function refresh(){tg.hidden=true;if(!client)return status("尚未設定登入服務");$("admin").hidden=true;$("admin").replaceChildren();const row=await loadMembership(client);if(row)await mountAdmin(client,$("admin"));$("member").textContent=({trial:"免費體驗中",paid:"月租有效",expired:"會員已到期",blocked:"尚未登入或已停用"})[membership(row)]; const expiry=membership(row)==="paid"?row?.paid_until:row?.trial_ends_at; $("days").textContent=["trial","paid"].includes(membership(row))?"剩餘 "+Math.max(0,Math.ceil((Date.parse(expiry)-Date.now())/86400000))+" 天":""; $("patrol").hidden=true;$("patrol").replaceChildren();$("rules").hidden=true;$("connect").hidden=true;if(!row||!["trial","paid"].includes(membership(row)))return;$("rules").hidden=false;$("connect").hidden=false;const accounts=await listAccounts(client);await resumeSocial(accounts);if(!accounts.length)status("尚未連結社群帳號，請先授權。");$("account").replaceChildren(...accounts.map(a=>new Option(a.platform+" / "+a.account_id,JSON.stringify(a))));resetPosts();$("loadPosts").disabled=!accounts.length;$("ruleList").replaceChildren(...(await listRules(client)).map(r=>{const li=document.createElement("li");li.textContent=r.platform+" / "+r.post_id+" / "+r.keyword+" / "+(r.enabled?"啟用":"停用");return li;}));}
let postRequest=0;
function resetPosts(){postRequest++;$("post").replaceChildren(new Option("請先讀取貼文",""));$("post").disabled=true;$("save").disabled=true;$("postStatus").textContent="";}
const run=fn=>async()=>{try{await fn();}catch{status("操作未完成，請確認登入、會員資格及服務設定。");}};
for(const [id,p] of [["line","custom:line-oauth"]]){$(id).disabled=!client;$(id).onclick=run(()=>login(client,p));}
$("logout").disabled=!client;$("logout").onclick=run(async()=>{sessionStorage.removeItem("app11-chain");const r=await client.auth.signOut();if(r.error)throw r.error;await refresh();});
$("rules").onsubmit=e=>{e.preventDefault();void run(async()=>{await saveRule(client,{...JSON.parse($("account").value),post_id:$("post").value,keyword:$("keyword").value,reply:$("reply").value,enabled:$("enabled").checked});await refresh();status("規則已儲存");})();};
async function authorize(p){const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login_required");const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-oauth?platform="+p,{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token}});const body=await r.json();if(!r.ok||!body.url)throw Error("authorization_unavailable");const u=new URL(body.url);if(u.protocol!=="https:"||!["www.facebook.com","threads.net"].includes(u.hostname))throw Error("invalid_redirect");location.assign(u.href);}
for(const p of ["facebook","instagram","threads"]){$(p).onclick=run(async()=>{sessionStorage.removeItem("app11-chain");await authorize(p);});}
const chain=document.createElement("button");chain.type="button";chain.textContent="IG＋Threads 連續授權";$("threads").after(chain);chain.hidden=true;
const chainStatus=document.createElement("p");chainStatus.setAttribute("role","status");chain.after(chainStatus);chainStatus.hidden=true;
async function nextSocial(accounts,userId){
 const next=["instagram","threads"].find(p=>!accounts.some(a=>a.platform===p));
 if(!next){sessionStorage.removeItem("app11-chain");chainStatus.textContent="IG 與 Threads 均已有連結紀錄。";return;}
 sessionStorage.setItem("app11-chain",JSON.stringify({userId,platform:next,until:Date.now()+600000}));
 chainStatus.textContent="正在前往 "+next+" 授權…";
 await authorize(next);
}
chain.onclick=async()=>{chain.disabled=true;try{const {data,error}=await client.auth.getUser();if(error||!data.user)throw Error("login");await nextSocial(await listAccounts(client),data.user.id);}catch{sessionStorage.removeItem("app11-chain");chainStatus.textContent="授權未完成，請重試或使用個別授權。";}finally{chain.disabled=false;}};
async function resumeSocial(accounts){
 const result=new URL(location.href).searchParams.get("social");
 if(!result)return;
 const raw=sessionStorage.getItem("app11-chain");sessionStorage.removeItem("app11-chain");
 if(!raw){const u=new URL(location.href);u.searchParams.delete("social");history.replaceState(null,"",u.href);status(result==="connected"?"社群授權成功":"社群授權未完成，請重試。");return;}
 const u=new URL(location.href);u.searchParams.delete("social");history.replaceState(null,"",u.href);
 try{const pending=JSON.parse(raw);const {data,error}=await client.auth.getUser();if(error||data.user?.id!==pending.userId||pending.until<Date.now()||result!=="connected"||!accounts.some(a=>a.platform===pending.platform)){chainStatus.textContent="連續授權已停止，請重新操作。";return;}await nextSocial(accounts,pending.userId);}catch{sessionStorage.removeItem("app11-chain");chainStatus.textContent="連續授權未完成，請重新操作。";}
}

$("account").onchange=resetPosts;
$("post").onchange=()=>{$("save").disabled=!$("post").value;};
$("loadPosts").onclick=async()=>{resetPosts();const seq=postRequest;const account=$("account").value;if(!account)return; $("postStatus").textContent="讀取中…";try{const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login");const a=JSON.parse(account);const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-posts",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({platform:a.platform,account_id:a.account_id})});const body=await r.json();if(seq!==postRequest||account!==$("account").value)return;if(!r.ok||!Array.isArray(body.posts))throw Error("read");$("post").replaceChildren(new Option("請選擇貼文",""),...body.posts.map(p=>new Option((p.time||"").slice(0,10)+" "+(p.text||"無文字貼文")+" / "+p.id,p.id)));$("post").disabled=!body.posts.length;$("postStatus").textContent="已取得 "+body.posts.length+" 則貼文"+(body.has_more?"（僅顯示最新一頁）":"");}catch{if(seq===postRequest)$("postStatus").textContent="讀取失敗，請確認社群授權及服務設定。";}};
$("google").disabled=true;void run(refresh)();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});

tg.onclick=run(async()=>{const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login");const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/telegram-member?action=link",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token}});const b=await r.json();if(!r.ok||!b.url)throw Error("binding");const u=new URL(b.url);if(u.protocol!=="https:"||u.hostname!=="t.me"||!/^\/[A-Za-z0-9_]{5,32}$/.test(u.pathname)||! /^[a-f0-9]{48}$/.test(u.searchParams.get("start")||""))throw Error("redirect");location.assign(u.href);});
