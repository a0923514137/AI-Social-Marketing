// 模板設定（第一層，零 AI token）：選模板、填欄位、預覽、確認後
// 沿用既有 saveRule 寫入 app_post_rules，不新增資料表、不改後端。

export const TEMPLATES = [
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
export function mountTemplates(client, { saveRule, onSaved, status }) {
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
