import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import {mountAdmin} from "./admin.mjs?v=20261203-v08";
import {login,loadMembership,membership} from "./member.mjs";
import {listAccounts,listRules,saveRule,manageRule} from "./post-rules.mjs?v=rules-2";
// 模板設定（第一層，零 AI token）：選模板、填欄位、預覽、確認後
// 沿用既有 saveRule 寫入 app_post_rules，不新增資料表、不改後端。

const TEMPLATES = [
  {
    id: "keyword-link",
    name: "留言關鍵字送連結",
    desc: "粉絲留言關鍵字，自動回覆你指定的連結",
    keywordPlaceholder: "例如：連結",
    fields: [
      { key: "link", label: "連結網址", placeholder: "https://…", required: true },
    ],
    reply: v => `來囉！你要的連結在這裡 👉 ${v.link}\n有任何問題都可以再留言問我喔！`,
  },
  {
    id: "price",
    name: "問價格自動回",
    desc: "粉絲問價格或多少錢，自動回覆價格說明",
    keywordPlaceholder: "例如：價格",
    fields: [
      { key: "price", label: "價格說明", placeholder: "例如：每個月 60 元，新會員免費體驗 30 天", required: true },
      { key: "link", label: "購買或了解更多連結（選填）", placeholder: "https://…", required: false },
    ],
    reply: v => `謝謝你詢問！${v.price}。` + (v.link ? `\n詳細說明和加入方式在這裡 👉 ${v.link}` : "") + `\n有其他問題歡迎再問我！`,
  },
  {
    id: "free-trial",
    name: "領免費試用",
    desc: "粉絲留言關鍵字，自動送上免費試用連結",
    keywordPlaceholder: "例如：免費",
    fields: [
      { key: "link", label: "免費試用連結", placeholder: "https://…", required: true },
      { key: "days", label: "免費天數（選填）", placeholder: "例如：30", required: false },
    ],
    reply: v => `太好了！免費試用${v.days ? ` ${v.days} 天` : ""}在這裡領取 👉 ${v.link}\n不用先付費，先用用看，喜歡再加入就好！`,
  },
  {
    id: "coupon",
    name: "關鍵字領優惠／折扣碼",
    desc: "粉絲留言關鍵字，自動回覆折扣碼或優惠連結",
    keywordPlaceholder: "例如：優惠",
    fields: [
      { key: "code", label: "折扣碼（選填）", placeholder: "例如：WELCOME100", required: false },
      { key: "link", label: "優惠連結（選填）", placeholder: "https://…", required: false },
    ],
    reply: v => `優惠來囉！` + (v.code ? `\n折扣碼：${v.code}` : "") + (v.link ? `\n點這裡使用 👉 ${v.link}` : "") + `\n數量有限，把握機會喔！`,
  },
];

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

// mountTemplates(client, { saveRule, onSaved, status })
// 回傳 update(accounts)：登入狀態或帳號清單改變時呼叫。
function mountTemplates(client, { saveRule, onSaved, status }) {
  const root = document.getElementById("templates");
  if (!root) return () => {};
  root.replaceChildren();

  root.append(el("h2", "② 快速模板設定"));
  root.append(el("p", "選一個模板，填關鍵字和連結，確認預覽後就會自動建立規則，不用自己想文案。", "tpl-hint"));

  const cards = el("div", null, "tpl-cards");
  const form = el("form", null, "tpl-form");
  form.hidden = true;
  root.append(cards, form);

  let current = null;
  let accounts = [];
  let postRequest = 0;

  // --- 表單欄位 ---
  const accountLabel = el("label", "社群帳號");
  const accountSel = el("select");
  accountSel.required = true;
  accountLabel.append(accountSel);

  const postLabel = el("label", "選擇貼文");
  const postSel = el("select");
  postSel.required = true;
  postSel.disabled = true;
  postSel.append(new Option("請先讀取貼文", ""));
  postLabel.append(postSel);

  const loadBtn = el("button", "讀取最新貼文");
  loadBtn.type = "button";
  const postStatus = el("p", null, "tpl-status");
  postStatus.setAttribute("role", "status");

  const keywordLabel = el("label", "關鍵字（粉絲留言包含這個詞就會觸發）");
  const keywordInput = el("input");
  keywordInput.required = true;
  keywordInput.maxLength = 100;
  keywordLabel.append(keywordInput);

  const fieldsBox = el("div", null, "tpl-fields");

  const replyLabel = el("label", "自動回覆內容（可修改）");
  const replyInput = el("textarea");
  replyInput.required = true;
  replyInput.maxLength = 2000;
  replyLabel.append(replyInput);

  const enabledLabel = el("label", null, "tpl-enabled");
  const enabledInput = el("input");
  enabledInput.type = "checkbox";
  enabledInput.checked = true;
  enabledLabel.append(enabledInput, document.createTextNode("建立後立即啟用"));

  const preview = el("div", null, "tpl-preview");
  const previewTitle = el("strong", "預覽：粉絲留言後會收到");
  const previewBody = el("p");
  preview.append(previewTitle, previewBody);

  const submitBtn = el("button", "確認建立規則", "tpl-submit");
  submitBtn.type = "submit";
  submitBtn.disabled = true;

  form.append(accountLabel, postLabel, loadBtn, postStatus, keywordLabel,
    fieldsBox, replyLabel, enabledLabel, preview, submitBtn);

  const fieldInputs = new Map();

  function values() {
    const v = {};
    for (const [key, input] of fieldInputs) v[key] = input.value.trim();
    return v;
  }

  function refreshPreview() {
    if (!current) return;
    const v = values();
    // 使用者手動改過回覆內容後，不再自動覆蓋
    if (!replyInput.dataset.edited) replyInput.value = current.reply(v);
    previewBody.textContent = replyInput.value || "（填好欄位後會顯示預覽）";
    const fieldsOk = current.fields.every(f => !f.required || v[f.key]);
    submitBtn.disabled = !(accountSel.value && postSel.value &&
      keywordInput.value.trim() && replyInput.value.trim() && fieldsOk);
  }

  function resetPosts() {
    postRequest++;
    postSel.replaceChildren(new Option("請先讀取貼文", ""));
    postSel.disabled = true;
    postStatus.textContent = "";
    refreshPreview();
  }

  function selectTemplate(tpl) {
    current = tpl;
    for (const card of cards.children)
      card.classList.toggle("tpl-selected", card.dataset.id === tpl.id);
    keywordInput.placeholder = tpl.keywordPlaceholder;
    if (!keywordInput.value.trim())
      keywordInput.value = tpl.keywordPlaceholder.replace("例如：", "");
    fieldInputs.clear();
    fieldsBox.replaceChildren(...tpl.fields.map(f => {
      const label = el("label", f.label);
      const input = el("input");
      input.placeholder = f.placeholder;
      input.required = f.required;
      input.maxLength = 500;
      input.oninput = refreshPreview;
      fieldInputs.set(f.key, input);
      label.append(input);
      return label;
    }));
    delete replyInput.dataset.edited;
    form.hidden = false;
    refreshPreview();
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  for (const tpl of TEMPLATES) {
    const card = el("button", null, "tpl-card");
    card.type = "button";
    card.dataset.id = tpl.id;
    card.append(el("strong", tpl.name), el("span", tpl.desc));
    card.onclick = () => selectTemplate(tpl);
    cards.append(card);
  }

  accountSel.onchange = resetPosts;
  postSel.onchange = refreshPreview;
  keywordInput.oninput = refreshPreview;
  replyInput.oninput = () => { replyInput.dataset.edited = "1"; refreshPreview(); };

  loadBtn.onclick = async () => {
    resetPosts();
    const seq = postRequest;
    const account = accountSel.value;
    if (!account) return;
    postStatus.textContent = "讀取中…";
    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data.session) throw Error("login");
      const a = JSON.parse(account);
      const r = await fetch(
        "https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-posts",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + data.session.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ platform: a.platform, account_id: a.account_id }),
        });
      const body = await r.json();
      if (seq !== postRequest || account !== accountSel.value) return;
      if (!r.ok || !Array.isArray(body.posts)) throw Error("read");
      postSel.replaceChildren(
        new Option("請選擇貼文", ""),
        ...body.posts.map(p => new Option(
          (p.time || "").slice(0, 10) + " " + (p.text || "無文字貼文") + " / " + p.id,
          p.id)));
      postSel.disabled = !body.posts.length;
      postStatus.textContent = "已取得 " + body.posts.length + " 則貼文" +
        (body.has_more ? "（僅顯示最新一頁）" : "");
    } catch {
      if (seq === postRequest)
        postStatus.textContent = "讀取失敗，請確認社群授權及服務設定。";
    }
    refreshPreview();
  };

  form.onsubmit = async e => {
    e.preventDefault();
    if (!current) return;
    submitBtn.disabled = true;
    try {
      await saveRule(client, {
        ...JSON.parse(accountSel.value),
        post_id: postSel.value,
        keyword: keywordInput.value,
        reply: replyInput.value,
        enabled: enabledInput.checked,
      });
      status(`「${current.name}」規則已建立`);
      if (onSaved) await onSaved();
    } catch {
      status("規則建立失敗，請確認登入、會員資格及欄位內容。");
    } finally {
      refreshPreview();
    }
  };

  return function update(nextAccounts) {
    accounts = nextAccounts || [];
    accountSel.replaceChildren(...accounts.map(a =>
      new Option(a.platform + " / " + a.account_id, JSON.stringify(a))));
    loadBtn.disabled = !accounts.length;
    resetPosts();
  };
}

const $=id=>document.getElementById(id), status=t=>{$("detail").textContent=t;};
const client=createClient("https://kxwqhuaiplclueehyxdz.supabase.co","sb_publishable_iBPK7inIpaSIw71cPB14Ug_AwCxzz8X",{auth:{flowType:"pkce",detectSessionInUrl:true}});
const updateTemplates=mountTemplates(client,{saveRule,status,onSaved:async()=>renderRules(await listRules(client))});
const tg=document.createElement("button");tg.type="button";tg.textContent="綁定 Telegram 管理機器人";tg.hidden=true;$("connect").after(tg);
async function refresh(){tg.hidden=true;if(!client)return status("尚未設定登入服務");$("admin").hidden=true;$("admin").replaceChildren();const row=await loadMembership(client);if(row)await mountAdmin(client,$("admin"));$("member").textContent=({trial:"免費體驗中",paid:"月租有效",expired:"會員已到期",blocked:"尚未登入或已停用"})[membership(row)]; const expiry=membership(row)==="paid"?row?.paid_until:row?.trial_ends_at; $("days").textContent=["trial","paid"].includes(membership(row))?"剩餘 "+Math.max(0,Math.ceil((Date.parse(expiry)-Date.now())/86400000))+" 天":""; $("patrol").hidden=true;$("patrol").replaceChildren();$("rules").hidden=true;$("templates").hidden=true;updateTemplates([]);$("connect").hidden=true;if(!row||!["trial","paid"].includes(membership(row)))return;$("rules").hidden=false;$("templates").hidden=false;$("connect").hidden=false;tg.hidden=false;const accounts=await listAccounts(client);await resumeSocial(accounts);if(!accounts.length)status("尚未連結社群帳號，請先授權。");$("account").replaceChildren(...accounts.map(a=>new Option(a.platform+" / "+a.account_id,JSON.stringify(a))));updateTemplates(accounts);resetPosts();$("loadPosts").disabled=!accounts.length;renderRules(await listRules(client));}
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

function renderRules(rows){$("ruleList").replaceChildren(...rows.map(r=>{const li=document.createElement("li");li.className="rule-card";const title=document.createElement("strong");title.textContent=({facebook:"Facebook",instagram:"Instagram",threads:"Threads"})[r.platform]||r.platform;const state=document.createElement("span");state.className=r.enabled?"rule-on":"rule-off";state.textContent=r.enabled?"啟用中":"已暫停";const key=document.createElement("p");key.textContent="關鍵字："+r.keyword;const post=document.createElement("small");post.textContent="貼文："+r.post_id;const reply=document.createElement("p");reply.textContent=r.reply;const actions=document.createElement("div");actions.className="rule-actions";const btn=(label,cls,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls;b.onclick=async()=>{for(const x of actions.querySelectorAll("button"))x.disabled=true;try{await fn();}catch{status("規則操作失敗，請重試。");}finally{for(const x of actions.querySelectorAll("button"))x.disabled=false;}};return b;};const apply=async(action,value)=>{await manageRule(client,r,action,value);renderRules(await listRules(client));status("規則已更新");};actions.append(btn("修改","rule-edit",async()=>{const v=prompt("修改回覆內容",r.reply);if(v!==null)await apply("edit",v);}),btn(r.enabled?"暫停":"啟用",r.enabled?"rule-pause":"rule-enable",()=>apply("toggle")),btn("刪除","rule-delete",async()=>{if(confirm("確定刪除此規則？"))await apply("delete");}));li.append(title,state,key,post,reply,actions);return li;}));}
