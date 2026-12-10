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
  root.append(el("p",
    "規則可以先建好：①社群帳號授權完成後就會自動生效，不用重設。"
    + "每個會員只會看到自己連結的帳號與規則，不會看到別人的。",
    "tpl-hint"));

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
      if (!r.ok || !Array.isArray(body.posts)) throw Error(body.error || ("http_" + r.status));
      postSel.replaceChildren(
        new Option("請選擇貼文", ""),
        ...body.posts.map(p => new Option(
          (p.time || "").slice(0, 10) + " " + (p.text || "無文字貼文") + " / " + p.id,
          p.id)));
      postSel.disabled = !body.posts.length;
      postStatus.textContent = "已取得 " + body.posts.length + " 則貼文" +
        (body.has_more ? "（僅顯示最新一頁）" : "");
    } catch (e) {
      if (seq === postRequest)
        postStatus.textContent = "讀取貼文失敗（" + (e.message || "unknown") + "）。請先到①重新連結這個社群帳號再試；若仍失敗，把這行錯誤訊息截圖給管理員。";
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
      new Option(({facebook:"Facebook 粉絲專頁",instagram:"Instagram",threads:"Threads"}[a.platform]||a.platform)+"（已連結）", JSON.stringify(a))));
    loadBtn.disabled = !accounts.length;
    resetPosts();
  };
}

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
    + "串好之後回到這裡，用下方快速模板完成你的關鍵字回覆設定；審核通過搬到全自動時，規則不用重設。",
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

  // 步驟 2 完成後銜接到①社群帳號授權：兩邊授權各自獨立，誠實說明。
  const step2Done = el("div", null, "ob-step2-done");
  step2Done.append(el("p",
    "在 Muse 串好之後，接著到下方「① 社群帳號授權」連結你自己的平台，"
    + "就能用②快速模板設定你自己的關鍵字。先講清楚兩邊的差別："
    + "Muse 串接是先行半自動版，留言由 Muse 草擬、你確認後才送出；"
    + "①社群帳號授權是正式系統的全自動，Meta 審核通過前一般會員授權可能被擋，"
    + "被擋時先用 Muse 先行版，關鍵字規則照樣先在②模板設定建好，"
    + "審核通過後完成授權即可啟用、不用重設。"
    + "Muse 那邊的授權不會轉移到正式系統，正式系統要另外授權一次。",
    "tpl-hint"));
  const toConnectBtn = el("button", "前往①社群帳號授權，連結自己的平台 →", "tpl-submit ob-go");
  toConnectBtn.type = "button";
  const toConnectHint = el("p", null, "tpl-status");
  toConnectHint.setAttribute("role", "status");
  toConnectBtn.onclick = () => {
    const connect = document.getElementById("connect");
    if (connect && !connect.hidden) {
      connect.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      toConnectHint.textContent = "請先在上方用 LINE 或 Google 登入軍火庫，登入後①社群帳號授權就會出現。";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  step2Done.append(toConnectBtn, toConnectHint);
  step2.append(step2Done);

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
  step3.append(el("h3", "步驟 3　回到軍火庫，完成關鍵字設定"));
  step3.append(el("p",
    "我們沒辦法從這裡檢查你的 Muse 串好了沒，請自己確認後逐項勾選。"
    + "全部完成後，到下方「② 快速模板設定」建立你的規則（還沒登入的話先用 LINE 或 Google 登入）。"
    + "正式全自動系統審核通過後會協助你搬家，關鍵字和文案不用重設。"));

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
  const goBtn = el("button", "前往快速模板設定 →", "tpl-submit ob-go");
  goBtn.type = "button";
  const goHint = el("p", null, "tpl-status");
  goHint.setAttribute("role", "status");

  function refreshChecks() {
    const checks = checksFor();
    const all = checks.every(([key]) => saved[key]);
    goBtn.disabled = !all;
    goHint.textContent = all
      ? "都完成了！到快速模板設定建立你的第一條規則吧。"
      : `完成上面 ${checks.length} 項勾選後，就能前往快速模板設定。`;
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
    const tplSection = document.getElementById("templates");
    if (tplSection && !tplSection.hidden) {
      tplSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      goHint.textContent = "請先在上方用 LINE 或 Google 登入軍火庫，登入後快速模板設定就會出現。";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  step3.append(checkList, goBtn, goHint);
  renderStep1();
  renderChecks();

  root.append(step1, step2, step3);

  // ①授權區回連先行步驟 + 誠實說明（只加一次）。
  const connect = document.getElementById("connect");
  if (connect && !connect.querySelector(".ob-backlink")) {
    const backBox = el("div", null, "ob-backlink");
    backBox.append(el("p",
      "這裡是正式系統的全自動授權：連結你自己的 FB／IG／Threads 後，"
      + "②快速模板建好的關鍵字規則就會自動生效，每個會員只會看到自己的帳號與規則。"
      + "Meta 審核通過前一般會員授權可能被擋，被擋時先用上方 Muse 先行版（草擬回覆、你確認送出），"
      + "規則先建好，審核通過後回來授權即可啟用、不用重設。"
      + "Muse 的授權不會轉移到這裡，這裡要另外授權一次。",
      "tpl-hint"));
    const backBtn = el("button", "還沒串 Muse？先完成先行步驟 ↑", "ob-copy");
    backBtn.type = "button";
    backBtn.onclick = () => root.scrollIntoView({ behavior: "smooth", block: "start" });
    backBox.append(backBtn);
    connect.append(backBox);
  }
}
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
let updateTemplates=()=>{};try{updateTemplates=mountTemplates(client,{saveRule,status,onSaved:async()=>renderRules(await listRules(client))});}catch(e){console.error("templates",e);}
const tg=document.createElement("button");tg.type="button";tg.textContent="綁定 Telegram 管理機器人";tg.hidden=true;$("connect").after(tg);
async function refresh(){tg.hidden=true;if(!client)return status("尚未設定登入服務");
 const {data:sessionData}=await client.auth.getSession().catch(()=>({data:{}}));
 const loggedIn=!!sessionData?.session;
 $("line").hidden=loggedIn;$("logout").hidden=!loggedIn;
 if(authCallbackError){loginStatus.textContent="LINE 登入未完成："+authCallbackError+"。請再試一次；若一直失敗，把這行截圖給管理員。";showLoopBreakerIfNeeded();}
 else if(!loggedIn)showLoopBreakerIfNeeded();$("admin").hidden=true;$("admin").replaceChildren();const row=await loadMembership(client);if(row){try{await mountAdmin(client,$("admin"));}catch(e){console.error("admin",e);}}$("member").textContent=loggedIn&&!row?"已登入，查不到會員資格（請聯絡客服，不要重複登入）":({trial:"免費體驗中",paid:"月租有效",expired:"會員已到期",blocked:"尚未登入或已停用"})[membership(row)]; const expiry=membership(row)==="paid"?row?.paid_until:row?.trial_ends_at; $("days").textContent=["trial","paid"].includes(membership(row))?"剩餘 "+Math.max(0,Math.ceil((Date.parse(expiry)-Date.now())/86400000))+" 天":""; $("patrol").hidden=true;$("patrol").replaceChildren();$("rules").hidden=true;$("templates").hidden=true;updateTemplates([]);$("connect").hidden=true;if(!row||!["trial","paid"].includes(membership(row)))return;$("rules").hidden=false;$("templates").hidden=false;$("connect").hidden=false;tg.hidden=false;const accounts=await listAccounts(client);await resumeSocial(accounts);if(!accounts.length)status("尚未連結社群帳號，請先授權。");$("account").replaceChildren(...accounts.map(a=>new Option(({facebook:"Facebook 粉絲專頁",instagram:"Instagram",threads:"Threads"}[a.platform]||a.platform)+"（已連結）",JSON.stringify(a))));updateTemplates(accounts);resetPosts();$("loadPosts").disabled=!accounts.length;renderRules(await listRules(client));}
let postRequest=0;
function resetPosts(){postRequest++;$("post").replaceChildren(new Option("請先讀取貼文",""));$("post").disabled=true;$("save").disabled=true;$("postStatus").textContent="";}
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
const connectStatus=nearStatus("threads","connectStatus");
for(const [id,p] of [["line","custom:line-oauth"]]){$(id).disabled=!client;$(id).onclick=async()=>{const b=$(id),old=b.textContent;b.disabled=true;b.textContent="正在前往 LINE 登入…";loginStatus.textContent="正在前往 LINE 登入，請稍候…";try{const {data}=await client.auth.getSession();if(data.session){b.disabled=false;b.textContent=old;loginStatus.textContent="已登入，不用重複登入。";await refresh();return;}
recordAuthAttempt();await login(client,p);}catch(e){b.disabled=false;b.textContent=old;loginStatus.textContent="LINE 登入未完成（"+(e.message||"unknown")+"），請再試一次；若一直失敗，把這行截圖給管理員。";}};}
$("logout").disabled=!client;$("logout").onclick=run(async()=>{sessionStorage.removeItem("app11-chain");clearAuthAttempts();authCallbackError="";const r=await client.auth.signOut();if(r.error)throw r.error;await refresh();});
$("rules").onsubmit=e=>{e.preventDefault();void run(async()=>{await saveRule(client,{...JSON.parse($("account").value),post_id:$("post").value,keyword:$("keyword").value,reply:$("reply").value,enabled:$("enabled").checked});await refresh();status("規則已儲存");})();};
async function authorize(p){const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login_required（登入已失效，請先重新登入）");const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),20000);let r;try{r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-oauth?platform="+p,{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token},signal:ctrl.signal});}catch(e){throw Error(e.name==="AbortError"?"timeout（服務回應太慢，請再試一次）":"network（網路連不上授權服務）");}finally{clearTimeout(timer);}const body=await r.json().catch(()=>({}));if(!r.ok||!body.url)throw Error((body.error||("http_"+r.status))+"（授權服務未回傳連結）");const u=new URL(body.url);if(u.protocol!=="https:"||!["www.facebook.com","www.instagram.com","threads.net"].includes(u.hostname))throw Error("invalid_redirect");location.assign(u.href);}
for(const p of ["facebook","instagram","threads"]){$(p).onclick=async()=>{const b=$(p),old=b.textContent;if(b.disabled)return;b.disabled=true;b.textContent="正在前往授權…";connectStatus.textContent="正在取得授權連結，請稍候，不要重複點…";try{sessionStorage.removeItem("app11-chain");await authorize(p);}catch(e){b.disabled=false;b.textContent=old;connectStatus.textContent="連結未完成（"+(e.message||"unknown")+"）。請再試一次；若一直失敗，把這行截圖給管理員。";}};}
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
$("loadPosts").onclick=async()=>{resetPosts();const seq=postRequest;const account=$("account").value;if(!account)return; $("postStatus").textContent="讀取中…";try{const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login");const a=JSON.parse(account);const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/social-posts",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({platform:a.platform,account_id:a.account_id})});const body=await r.json();if(seq!==postRequest||account!==$("account").value)return;if(!r.ok||!Array.isArray(body.posts))throw Error(body.error||("http_"+r.status));$("post").replaceChildren(new Option("請選擇貼文",""),...body.posts.map(p=>new Option((p.time||"").slice(0,10)+" "+(p.text||"無文字貼文")+" / "+p.id,p.id)));$("post").disabled=!body.posts.length;$("postStatus").textContent="已取得 "+body.posts.length+" 則貼文"+(body.has_more?"（僅顯示最新一頁）":"");}catch(e){if(seq===postRequest)$("postStatus").textContent="讀取貼文失敗（"+(e.message||"unknown")+"）。請先到①重新連結這個社群帳號再試；若仍失敗，把這行錯誤訊息截圖給管理員。";}};
$("google").disabled=true;
let refreshTimer=0;
client.auth.onAuthStateChange(()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>void run(refresh)(),300);});
void (async()=>{await handleAuthCallback();await run(refresh)();})();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});

tg.onclick=run(async()=>{const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error("login");const r=await fetch("https://kxwqhuaiplclueehyxdz.supabase.co/functions/v1/telegram-member?action=link",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token}});const b=await r.json();if(!r.ok||!b.url)throw Error("binding");const u=new URL(b.url);if(u.protocol!=="https:"||u.hostname!=="t.me"||!/^\/[A-Za-z0-9_]{5,32}$/.test(u.pathname)||! /^[a-f0-9]{48}$/.test(u.searchParams.get("start")||""))throw Error("redirect");location.assign(u.href);});

function renderRules(rows){$("ruleList").replaceChildren(...rows.map(r=>{const li=document.createElement("li");li.className="rule-card";const title=document.createElement("strong");title.textContent=({facebook:"Facebook",instagram:"Instagram",threads:"Threads"})[r.platform]||r.platform;const state=document.createElement("span");state.className=r.enabled?"rule-on":"rule-off";state.textContent=r.enabled?"啟用中":"已暫停";const key=document.createElement("p");key.textContent="關鍵字："+r.keyword;const post=document.createElement("small");post.textContent="貼文："+r.post_id;const reply=document.createElement("p");reply.textContent=r.reply;const actions=document.createElement("div");actions.className="rule-actions";const btn=(label,cls,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.className=cls;b.onclick=async()=>{for(const x of actions.querySelectorAll("button"))x.disabled=true;try{await fn();}catch{status("規則操作失敗，請重試。");}finally{for(const x of actions.querySelectorAll("button"))x.disabled=false;}};return b;};const apply=async(action,value)=>{await manageRule(client,r,action,value);renderRules(await listRules(client));status("規則已更新");};actions.append(btn("修改","rule-edit",async()=>{const v=prompt("修改回覆內容",r.reply);if(v!==null)await apply("edit",v);}),btn(r.enabled?"暫停":"啟用",r.enabled?"rule-pause":"rule-enable",()=>apply("toggle")),btn("刪除","rule-delete",async()=>{if(confirm("確定刪除此規則？"))await apply("delete");}));li.append(title,state,key,post,reply,actions);return li;}));}
