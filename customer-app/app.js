import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import {mountAdmin} from "./admin.mjs";
import {login,loadMembership,membership} from "./member.mjs";
import {listAccounts,listRules,saveRule} from "./post-rules.mjs";
const $=id=>document.getElementById(id), status=t=>{$("detail").textContent=t;};
const client=createClient("https://kxwqhuaiplclueehyxdz.supabase.co","sb_publishable_iBPK7inIpaSIw71cPB14Ug_AwCxzz8X",{auth:{flowType:"pkce",detectSessionInUrl:true}});
async function refresh(){if(!client)return status("尚未設定登入服務");$("admin").hidden=true;$("admin").replaceChildren();const row=await loadMembership(client);if(row)await mountAdmin(client,$("admin"));$("member").textContent=({trial:"免費體驗中",paid:"月租有效",expired:"會員已到期",blocked:"尚未登入或已停用"})[membership(row)];$("rules").hidden=true;if(!row||!["trial","paid"].includes(membership(row)))return;$("rules").hidden=false;const accounts=await listAccounts(client);if(!accounts.length)status("尚未連結社群帳號；帳號授權功能待開放。");$("account").replaceChildren(...accounts.map(a=>new Option(a.platform+" / "+a.account_id,JSON.stringify(a))));$("save").disabled=!accounts.length||!["trial","paid"].includes(membership(row));$("ruleList").replaceChildren(...(await listRules(client)).map(r=>{const li=document.createElement("li");li.textContent=r.platform+" / "+r.post_id+" / "+r.keyword+" / "+(r.enabled?"啟用":"停用");return li;}));}
const run=fn=>async()=>{try{await fn();}catch{status("操作未完成，請確認登入、會員資格及服務設定。");}};
for(const [id,p] of [["line","custom:line-oauth"]]){$(id).disabled=!client;$(id).onclick=run(()=>login(client,p));}
$("logout").disabled=!client;$("logout").onclick=run(async()=>{const r=await client.auth.signOut();if(r.error)throw r.error;await refresh();});
$("rules").onsubmit=e=>{e.preventDefault();void run(async()=>{await saveRule(client,{...JSON.parse($("account").value),post_id:$("post").value,keyword:$("keyword").value,reply:$("reply").value,enabled:$("enabled").checked});await refresh();status("規則已儲存");})();};
$("google").disabled=true;void run(refresh)();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
