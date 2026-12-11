import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import {mountAdmin} from "./admin.mjs?v=20261203-v08";
import {login,loadMembership,membership} from "./member.mjs";
// 回覆模板定義：先行流程步驟 2 產生設定指令用。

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

// 雲端回覆先行流程：正式全自動系統 Meta 審核期間，客人先用自己的
// Muse 串接自己的社群（半自動：Muse 草擬、客人確認送出），之後
// 回到軍火庫用快速模板建立規則，審核通過搬家時規則不用重設。
// 無法程式驗證客人 Muse 是否串好，以勾選清單確認（存 localStorage）。
const MUSE_REFERRAL_CODE = "QRI58J";

function copyText(text, btn) {
  const done = () => {
    const old = btn.textContent;
    btn.textContent = "已複製 ✓";
    setTimeout(() => { btn.textContent = old; }, 2000);
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.append(ta);
  ta.select();
  try { document.execCommand("copy"); done(); } catch { /* 使用者可手動複製 */ }
  ta.remove();
}

function mountMuseOnboarding() {
  const root = document.getElementById("museOnboarding");
  if (!root) return;
  root.replaceChildren();

  root.append(el("h2", "雲端回覆先行版：先用 Muse 把社群串起來"));
  root.append(el("p",
    "正式全自動系統還在 Meta 審核中，先不用等：用你自己的 Muse 串接你的 FB／IG／Threads，"
    + "留言進來 Muse 會先分類、草擬回覆，你確認後再送出（半自動先行版，不是全自動）。"
    + "串好之後回到這裡看試玩示範；想要完整功能，下載技能版交給你的 Muse 幫你設定。",
    "tpl-hint"));

  // --- 步驟 1：下載 Muse + 推薦碼，或已註冊直接跳步驟 2 ---
  // 選擇存 localStorage；已註冊超過 48 小時不能兌換推薦碼，但不影響使用，
  // 勾選清單也要跟著調整，不能讓已註冊用戶卡在下載/填碼的勾選。
  let path = "new";
  try {
    if (localStorage.getItem("muse-onboarding-path") === "existing") path = "existing";
  } catch { /* 隱私模式忽略 */ }

  const step1 = el("div", null, "ob-step");
  step1.append(el("h3", "步驟 1　先確認你有 Muse"));
  const pathRow = el("div", null, "ob-path-row");
  const newBtn = el("button", "我還沒下載 Muse", "ob-path");
  const existingBtn = el("button", "我已經有 Muse", "ob-path");
  newBtn.type = existingBtn.type = "button";
  pathRow.append(newBtn, existingBtn);
  const step1Body = el("div");
  step1.append(pathRow, step1Body);

  function codeRowEl() {
    const codeRow = el("div", null, "ob-code-row");
    const copyCodeBtn = el("button", "複製推薦碼", "ob-copy");
    copyCodeBtn.type = "button";
    copyCodeBtn.onclick = () => copyText(MUSE_REFERRAL_CODE, copyCodeBtn);
    codeRow.append(el("strong", MUSE_REFERRAL_CODE, "ob-code"), copyCodeBtn);
    return codeRow;
  }
  function renderStep1() {
    newBtn.classList.toggle("ob-path-selected", path === "new");
    existingBtn.classList.toggle("ob-path-selected", path === "existing");
    newBtn.setAttribute("aria-pressed", String(path === "new"));
    existingBtn.setAttribute("aria-pressed", String(path === "existing"));
    step1Body.replaceChildren();
    if (path === "new") {
      step1Body.append(el("p",
        "到手機應用商店下載 Muse 並註冊。加入後 48 小時內，到 Muse 的「設定」兌換下方邀請碼，"
        + "你和邀請人雙方各得 10 億枚 Muse 代幣（實際獎勵以 App 內顯示為準）。"));
      step1Body.append(codeRowEl());
    } else {
      step1Body.append(el("p",
        "太好了，下載這步直接跳過。如果你是註冊 48 小時內的新用戶，還可以到 Muse 的「設定」"
        + "兌換下方邀請碼，雙方各得 10 億枚 Muse 代幣（以 App 內顯示為準）；"
        + "註冊超過 48 小時就不能兌換了，但完全不影響使用，少了代幣而已。"));
      step1Body.append(codeRowEl());
      const skipBtn = el("button", "直接到步驟 2：串接社群 ↓", "ob-copy ob-skip");
      skipBtn.type = "button";
      skipBtn.onclick = () =>
        step2.scrollIntoView({ behavior: "smooth", block: "start" });
      step1Body.append(skipBtn);
    }
  }
  function setPath(next) {
    path = next;
    try { localStorage.setItem("muse-onboarding-path", path); } catch { /* 隱私模式忽略 */ }
    renderStep1();
    renderChecks();
  }
  newBtn.onclick = () => setPath("new");
  existingBtn.onclick = () => setPath("existing");

  // --- 步驟 2：串接社群 + 複製設定指令 ---
  const step2 = el("div", null, "ob-step");
  step2.append(el("h3", "步驟 2　在 Muse 串接你的社群，貼上設定指令"));
  step2.append(el("p",
    "在 Muse 裡串接你自己的 Facebook、Instagram、Threads 帳號（串你平常經營的那個帳號，"
    + "授權前確認畫面顯示的是你的帳號）。然後選一個模板、填關鍵字和連結，"
    + "複製產生的設定指令，貼給你的 Muse，它就會幫你設定海巡和草擬回覆。"));

  const tplLabel = el("label", "選回覆模板");
  const tplSel = el("select");
  for (const tpl of TEMPLATES) tplSel.append(new Option(tpl.name, tpl.id));
  tplLabel.append(tplSel);

  const kwLabel = el("label", "關鍵字（粉絲留言包含這個詞就會觸發）");
  const kwInput = el("input");
  kwInput.maxLength = 100;
  kwLabel.append(kwInput);

  const fieldsBox = el("div", null, "tpl-fields");
  const fieldInputs = new Map();

  const patrolLabel = el("label", "海巡時間（Muse 每天檢查留言的時間）");
  const patrolSel = el("select");
  patrolSel.append(
    new Option("一天三次：早上 7 點、下午 1 點、晚上 9 點", "早上 7 點、下午 1 點、晚上 9 點"),
    new Option("一天兩次：早上 9 點、晚上 9 點", "早上 9 點、晚上 9 點"),
    new Option("一天一次：晚上 9 點", "晚上 9 點"));
  patrolLabel.append(patrolSel);

  const cmdLabel = el("label", "設定指令（複製後貼給你的 Muse）");
  const cmdInput = el("textarea", null, "ob-command");
  cmdInput.readOnly = true;
  cmdInput.rows = 10;
  cmdLabel.append(cmdInput);

  const copyCmdBtn = el("button", "複製設定指令", "ob-copy ob-copy-main");
  copyCmdBtn.type = "button";
  copyCmdBtn.onclick = () => copyText(cmdInput.value, copyCmdBtn);

  const form = el("div", null, "ob-form");
  form.append(tplLabel, kwLabel, fieldsBox, patrolLabel, cmdLabel, copyCmdBtn);
  step2.append(form);


  function currentTpl() {
    return TEMPLATES.find(t => t.id === tplSel.value) || TEMPLATES[0];
  }
  function refreshCommand() {
    const tpl = currentTpl();
    const v = {};
    for (const [key, input] of fieldInputs) v[key] = input.value.trim();
    const keyword = kwInput.value.trim() || tpl.keywordPlaceholder.replace("例如：", "");
    const reply = tpl.reply(v);
    cmdInput.value =
`請幫我設定社群留言海巡和自動回覆草稿，規則如下：

1. 每天 ${patrolSel.value}（Asia/Taipei）檢查我已串接的 Facebook、Instagram、Threads 新留言、私訊和提及，依「要回的／問價想買的／垃圾騷擾」分類整理給我。
2. 回覆模板：${tpl.name}。粉絲留言包含關鍵字「${keyword}」時，草擬這則回覆：「${reply}」
3. 所有回覆和私訊都先給我確認，我同意後才送出，不要直接自動送出。
4. 不要編造價格、庫存或交期；不確定的資訊標記「需我確認」。
5. 垃圾或騷擾留言只建議隱藏或忽略，不要自行刪除。
6. 如果平台出現限流或權限錯誤，停止該平台並告訴我，不要重試繞過。`;
  }
  function selectTpl() {
    const tpl = currentTpl();
    kwInput.placeholder = tpl.keywordPlaceholder;
    if (!kwInput.value.trim())
      kwInput.value = tpl.keywordPlaceholder.replace("例如：", "");
    fieldInputs.clear();
    fieldsBox.replaceChildren(...tpl.fields.map(f => {
      const label = el("label", f.label);
      const input = el("input");
      input.placeholder = f.placeholder;
      input.maxLength = 500;
      input.oninput = refreshCommand;
      fieldInputs.set(f.key, input);
      label.append(input);
      return label;
    }));
    refreshCommand();
  }
  tplSel.onchange = selectTpl;
  kwInput.oninput = refreshCommand;
  patrolSel.onchange = refreshCommand;
  selectTpl();

  // --- 步驟 3：檢查清單 + 回軍火庫完成設定 ---
  const step3 = el("div", null, "ob-step");
  step3.append(el("h3", "步驟 3　完成確認，試玩與下載技能版"));
  step3.append(el("p",
    "我們沒辦法從這裡檢查你的 Muse 串好了沒，請自己確認後逐項勾選。"
    + "全部完成後，到下方看試玩示範；想要完整功能就下載技能版，交給你的 Muse 幫你設定海巡與關鍵字。"));

  const checksFor = () => path === "existing"
    ? [
        ["account", "已確認我的 Muse 帳號可以正常登入"],
        ["connected", "已在 Muse 串接我的 FB／IG／Threads"],
        ["command", "已把設定指令貼給我的 Muse"],
      ]
    : [
        ["downloaded", "已下載 Muse 並完成註冊"],
        ["referral", "已在 48 小時內於設定兌換推薦碼 " + MUSE_REFERRAL_CODE],
        ["connected", "已在 Muse 串接我的 FB／IG／Threads"],
        ["command", "已把設定指令貼給我的 Muse"],
      ];
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem("muse-onboarding-checks") || "{}"); }
    catch { return {}; }
  })();
  const checkList = el("div", null, "ob-checks");
  const goBtn = el("button", "看試玩示範與技能版下載 ↓", "tpl-submit ob-go");
  goBtn.type = "button";
  const goHint = el("p", null, "tpl-status");
  goHint.setAttribute("role", "status");

  function refreshChecks() {
    const checks = checksFor();
    const all = checks.every(([key]) => saved[key]);
    goBtn.disabled = !all;
    goHint.textContent = all
      ? "都完成了！往下看試玩示範，或下載技能版交給 AI 設定。"
      : `完成上面 ${checks.length} 項勾選後，就能前往試玩與技能版下載。`;
    try { localStorage.setItem("muse-onboarding-checks", JSON.stringify(saved)); } catch { /* 隱私模式忽略 */ }
  }
  function renderChecks() {
    checkList.replaceChildren(...checksFor().map(([key, text]) => {
      const label = el("label", null, "tpl-enabled ob-check");
      const input = el("input");
      input.type = "checkbox";
      input.checked = !!saved[key];
      input.onchange = () => { saved[key] = input.checked; refreshChecks(); };
      label.append(input, document.createTextNode(text));
      return label;
    }));
    refreshChecks();
  }
  goBtn.onclick = () => {
    document.getElementById("demo")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  step3.append(checkList, goBtn, goHint);
  renderStep1();
  renderChecks();

  root.append(step1, step2, step3);

}

// 試玩模組 + 技能版下載：假留言示範，不是會員真實資料，不會真的送出回覆。
const DEMO_RULES=[
 {keyword:"連結",category:"要回的",reply:"來囉！你要的連結在這裡 👉（示範連結）有任何問題都可以再留言問我喔！"},
 {keyword:"免費",category:"問價想買的",reply:"太好了！免費試用在這裡領取 👉（示範連結）不用先付費，先用用看！"},
 {keyword:"價格",category:"問價想買的",reply:"價格說明在這裡 👉（示範連結）有問題再留言問我！"},
 {keyword:"多少錢",category:"問價想買的",reply:"價格說明在這裡 👉（示範連結）有問題再留言問我！"},
 {keyword:"折扣",category:"問價想買的",reply:"折扣碼來囉：DEMO888（示範）結帳時輸入就可以用！"},
 {keyword:"優惠",category:"問價想買的",reply:"折扣碼來囉：DEMO888（示範）結帳時輸入就可以用！"}];
const DEMO_COMMENTS=[
 {name:"小魚兒",platform:"Instagram",text:"請問連結在哪裡？想看完整工具清單"},
 {name:"阿哲",platform:"Facebook",text:"想領免費試用，要怎麼開始？"},
 {name:"Mia",platform:"Threads",text:"請問價格多少錢？有月費方案嗎"},
 {name:"小安",platform:"Instagram",text:"有折扣優惠嗎？想買給團隊用"},
 {name:"路人甲",platform:"Threads",text:"今天天氣真好，推推這篇"},
 {name:"廣告帳號",platform:"Facebook",text:"加我好友領獎金，保證賺錢",spam:true}];
function mountDemo() {
  const root = document.getElementById("demo");
  if (!root) return;
  root.replaceChildren();
  const head=el("h2","試玩：粉絲留言怎麼觸發自動回覆 ");
  head.append(el("span","示範","demo-badge"));
  root.append(head);
  root.append(el("p","按下面的按鈕，會有一則假的粉絲留言掉進來。留言命中關鍵字，自動回覆草稿就會即時出現並顯示海巡分類；實際使用時回覆會先給你確認，你同意才送出。","tpl-hint"));
  const feed=el("div",null,"demo-feed"); feed.id="demoFeed";
  const empty=el("p","還沒有留言，按「模擬一則粉絲留言」試玩看看。","tpl-hint demo-empty");
  feed.append(empty);
  const row=el("div",null,"demo-actions");
  const simBtn=el("button","＋ 模擬一則粉絲留言","demo-sim"); simBtn.type="button"; simBtn.id="demoSimulate";
  const clearBtn=el("button","清空留言","demo-clear"); clearBtn.type="button"; clearBtn.id="demoClear";
  const count=el("span","已模擬 0 則留言，自動回覆觸發 0 次","demo-count"); count.id="demoCount";
  row.append(simBtn,clearBtn,count);
  root.append(feed,row);
  let idx=0,total=0,triggered=0;
  const renderCount=()=>{count.textContent=`已模擬 ${total} 則留言，自動回覆觸發 ${triggered} 次`;};
  simBtn.onclick=()=>{
    const c=DEMO_COMMENTS[idx%DEMO_COMMENTS.length]; idx++; total++;
    empty.remove();
    const rule=c.spam?null:DEMO_RULES.find(r=>c.text.includes(r.keyword));
    const category=c.spam?"垃圾／騷擾":(rule?rule.category:"要回的");
    const item=el("div",null,"demo-item");
    const meta=el("div",null,"demo-meta");
    meta.append(el("strong",c.name),el("span",c.platform,"demo-platform"),el("span",`海巡分類：${category}`,"demo-category"));
    item.append(meta,el("p",c.text,"demo-text"));
    if(rule){triggered++;
      const reply=el("div",null,"demo-reply");
      reply.append(el("strong",`自動回覆草稿・命中關鍵字「${rule.keyword}」`),el("p",rule.reply));
      item.append(reply);
    }else{
      item.append(el("p",c.spam?"建議隱藏或忽略，不會自動回覆。":"未命中關鍵字，已分類待你親自回覆。","demo-pending"));
    }
    feed.prepend(item); renderCount();
  };
  clearBtn.onclick=()=>{feed.replaceChildren(empty);total=0;triggered=0;idx=0;renderCount();};
  const cta = el("div", null, "demo-cta");
  cta.append(el("h3", "想要這些功能？下載技能版 zip，交給 AI 幫你設定"));
  cta.append(el("p", "到 VIP 軍火庫下載「AI 社群關鍵字自動回覆技能」zip，把技能交給你自己的 Muse，AI 會一步步幫你設定海巡與關鍵字回覆，不用自己摸索。"));
  const link = el("a", "前往下載技能版 zip →", "demo-download");
  link.href = "vip/";
  cta.append(link);
  root.append(cta);
}
try{mountDemo();}catch(e){console.error("demo",e);}
try{mountMuseOnboarding();}catch(e){console.error("onboarding",e);}

const $=id=>document.getElementById(id), status=t=>{$("detail").textContent=t;};
const client=createClient("https://kxwqhuaiplclueehyxdz.supabase.co","sb_publishable_iBPK7inIpaSIw71cPB14Ug_AwCxzz8X",{auth:{flowType:"pkce",detectSessionInUrl:false}});
// LINE 登入回調處理：手動交換 code 才能看見錯誤。detectSessionInUrl 自動交換失敗時
// 會靜默吞掉錯誤、參數留在網址上，畫面看起來像沒登入，使用者反覆點 LINE 就變迴圈。
const AUTH_LOOP_KEY="line-login-attempts";
function authAttempts(){try{const now=Date.now();return JSON.parse(sessionStorage.getItem(AUTH_LOOP_KEY)||"[]").filter(t=>now-t<300000);}catch{return[];}}
function recordAuthAttempt(){try{sessionStorage.setItem(AUTH_LOOP_KEY,JSON.stringify([...authAttempts(),Date.now()]));}catch{}}
function clearAuthAttempts(){try{sessionStorage.removeItem(AUTH_LOOP_KEY);}catch{}}
function cleanAuthUrl(){const u=new URL(location.href);for(const k of ["code","error","error_code","error_description","state"])u.searchParams.delete(k);if(u.hash==="#_=_"||u.hash.startsWith("#access_token")||u.hash.startsWith("#error"))u.hash="";history.replaceState(null,"",u.href);}
let authCallbackError="";
async function handleAuthCallback(){
  const u=new URL(location.href);
  const err=u.searchParams.get("error_description")||u.searchParams.get("error");
  const code=u.searchParams.get("code");
  if(err){authCallbackError=err;cleanAuthUrl();return;}
  if(!code){if(u.hash==="#_=_")cleanAuthUrl();return;}
  try{
    const {data,error}=await client.auth.exchangeCodeForSession(code);
    if(error)throw error;
    if(!data.session)throw Error("no_session（登入成功但工作階段未建立）");
    clearAuthAttempts();
  }catch(e){
    // 常見原因：手機切到 LINE App 後用不同瀏覽器回來，PKCE verifier 不在這個瀏覽器。
    authCallbackError=(e.message||"exchange_failed")+"（可能是回來時換了瀏覽器，請全程用同一個外部瀏覽器操作）";
    recordAuthAttempt();
  }finally{cleanAuthUrl();}
}
async function refresh(){if(!client)return status("尚未設定登入服務");
 const {data:sessionData}=await client.auth.getSession().catch(()=>({data:{}}));
 const loggedIn=!!sessionData?.session;
 $("line").hidden=loggedIn;$("logout").hidden=!loggedIn;
 if(authCallbackError){loginStatus.textContent="LINE 登入未完成："+authCallbackError+"。請再試一次；若一直失敗，把這行截圖給管理員。";showLoopBreakerIfNeeded();}
 else if(!loggedIn)showLoopBreakerIfNeeded();$("admin").hidden=true;$("admin").replaceChildren();const row=await loadMembership(client);if(row){try{await mountAdmin(client,$("admin"));}catch(e){console.error("admin",e);}}$("member").textContent=loggedIn&&!row?"已登入，查不到會員資格（請聯絡客服，不要重複登入）":({trial:"免費體驗中",paid:"月租有效",expired:"會員已到期",blocked:"尚未登入或已停用"})[membership(row)]; const expiry=membership(row)==="paid"?row?.paid_until:row?.trial_ends_at; $("days").textContent=["trial","paid"].includes(membership(row))?"剩餘 "+Math.max(0,Math.ceil((Date.parse(expiry)-Date.now())/86400000))+" 天":""; $("patrol").hidden=true;$("patrol").replaceChildren();}
const run=fn=>async()=>{try{await fn();}catch{status("操作未完成，請確認登入、會員資格及服務設定。");}};
const nearStatus=(anchorId,id)=>{let n=document.getElementById(id);if(!n){n=document.createElement("p");n.id=id;n.setAttribute("role","status");n.className="tpl-status";$(anchorId).after(n);}return n;};
const loginStatus=nearStatus("logout","loginStatus");
const clearAuthBtn=document.createElement("button");clearAuthBtn.type="button";clearAuthBtn.textContent="清除登入狀態並重試";clearAuthBtn.hidden=true;loginStatus.after(clearAuthBtn);
clearAuthBtn.onclick=async()=>{clearAuthBtn.disabled=true;try{await client.auth.signOut({scope:"local"});}catch{}
 try{for(const k of Object.keys(localStorage))if(k.startsWith("sb-"))localStorage.removeItem(k);}catch{}
 clearAuthAttempts();cleanAuthUrl();location.replace(new URL("./",location.href).href);};
function showLoopBreakerIfNeeded(){
  if(authAttempts().length>=3){$("line").disabled=true;clearAuthBtn.hidden=false;
    loginStatus.textContent="偵測到登入反覆失敗，已先停止跳轉。請按「清除登入狀態並重試」，並全程用同一個外部瀏覽器操作（不要在 LINE 內建瀏覽器）。";}
}
for(const [id,p] of [["line","custom:line-oauth"]]){$(id).disabled=!client;$(id).onclick=async()=>{const b=$(id),old=b.textContent;b.disabled=true;b.textContent="正在前往 LINE 登入…";loginStatus.textContent="正在前往 LINE 登入，請稍候…";try{const {data}=await client.auth.getSession();if(data.session){b.disabled=false;b.textContent=old;loginStatus.textContent="已登入，不用重複登入。";await refresh();return;}
recordAuthAttempt();await login(client,p);}catch(e){b.disabled=false;b.textContent=old;loginStatus.textContent="LINE 登入未完成（"+(e.message||"unknown")+"），請再試一次；若一直失敗，把這行截圖給管理員。";}};}
$("logout").disabled=!client;$("logout").onclick=run(async()=>{clearAuthAttempts();authCallbackError="";const r=await client.auth.signOut();if(r.error)throw r.error;await refresh();});
("post").onchange=()=>{$("save").disabled=!$("post").value;};
$("loadPosts").onclick=async()=>{resetPosts();const seq=postRequest;const account=$("account").value;if(!account)return; $("postStatus").textContent="讀取中…";try{const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login");const a=JSON.parse(account);const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-posts",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({platform:a.platform,account_id:a.account_id})});const body=await r.json();if(seq!==postRequest||account!==$("account").value)return;if(!r.ok||!Array.isArray(body.posts))throw Error(body.error||("http_"+r.status));$("post").replaceChildren(new Option("請選擇貼文",""),...body.posts.map(p=>new Option((p.time||"").slice(0,10)+" "+(p.text||"無文字貼文")+" / "+p.id,p.id)));$("post").disabled=!body.posts.length;$("postStatus").textContent="已取得 "+body.posts.length+" 則貼文"+(body.has_more?"（僅顯示最新一頁）":"");}catch(e){if(seq===postRequest)$("postStatus").textContent="讀取貼文失敗（"+(e.message||"unknown")+"）。請先到①重新連結這個社群帳號再試；若仍失敗，把這行錯誤訊息截圖給管理員。";}};
$("google").disabled=true;
let refreshTimer=0;
client.auth.onAuthStateChange(()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>void run(refresh)(),300);});
void (async()=>{await handleAuthCallback();await run(refresh)();})();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});


