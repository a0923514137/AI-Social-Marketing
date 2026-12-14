import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { resolvePage, login } from "./member.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), "utf8");
const html = read("index.html");
const app = read("app.js");
const css = read("style.css");
const sw = read("sw.js");

// 網址參數版：/app/ 公開、?page=member 會員、?page=admin 管理員，
// 全部由同一 index.html + app.js 渲染，不需改部署 workflow。

test("判頁：三種 URL 與舊登入回調", () => {
  assert.equal(resolvePage(""), "public");
  assert.equal(resolvePage("?page=member"), "member");
  assert.equal(resolvePage("?page=admin"), "admin");
  assert.equal(resolvePage("?page=xxx"), "public");
  // 舊連結回調沒帶 page：視為會員中心，舊連結不失效
  assert.equal(resolvePage("?code=abc"), "member");
  assert.equal(resolvePage("?error=access_denied"), "member");
  // page 與 code/error 共存：以 page 為準
  assert.equal(resolvePage("?page=admin&code=abc"), "admin");
  assert.equal(resolvePage("?page=member&error=x"), "member");
});

test("區塊互斥：每個區塊只屬於指定頁面", () => {
  const viewOf = id => {
    const m = html.match(new RegExp(`id="${id}"[^>]*data-view="([^"]+)"`))
      || html.match(new RegExp(`data-view="([^"]+)"[^>]*id="${id}"`));
    assert.ok(m, `找不到 #${id} 的 data-view`);
    return m[1].split(" ");
  };
  assert.deepEqual(viewOf("museOnboarding"), ["public"]);
  assert.deepEqual(viewOf("demo"), ["public"]);
  // #member/#days 在 data-view="member" 的會員狀態卡內
  assert.match(html, /<section class="member-card" data-view="member"><h2>會員狀態<\/h2><p id="member"><\/p><p id="days"><\/p><\/section>/);
  assert.deepEqual(viewOf("patrol"), ["member"]);
  assert.deepEqual(viewOf("admin"), ["admin"]);
  // 登入按鈕在 data-view="member admin" 共用區內
  assert.match(html, /<div data-view="member admin">\s*<button id="line">/);
  // CSS 只顯示當前頁的 data-view
  for (const p of ["public", "member", "admin"])
    assert.match(css, new RegExp(`html\\[data-page="${p}"\\] \\[data-view~="${p}"\\]`));
  // 導覽連結用參數版，不再連子頁
  assert.match(html, /href="\?page=member"/);
  assert.doesNotMatch(html, /href="(member|admin)\/"/);
});

test("不再有子頁檔案，SW 不快取子頁", () => {
  assert.equal(existsSync(join(here, "member/index.html")), false);
  assert.equal(existsSync(join(here, "admin/index.html")), false);
  assert.doesNotMatch(sw, /member\/|admin\//);
});

test("app.js：教學只掛公開頁、管理員只掛 admin 頁、登入只跑會員/管理員頁", () => {
  assert.match(app, /resolvePage\(location\.search\)/);
  assert.match(app, /if\(PAGE==="public"\)\{try\{mountDemo/);
  assert.match(app, /PAGE==="admin"&&loggedIn/);
  assert.doesNotMatch(app, /if\(row\)\{try\{await mountAdmin/);
  assert.match(app, /if\(PAGE!=="public"\)/);
  // cleanAuthUrl 只刪回調參數，page 參數保留
  assert.match(app, /for\(const k of \["code","error","error_code","error_description","state"\]\)u\.searchParams\.delete\(k\)/);
});

test("LINE 登入 redirect 保留 page 參數、去掉舊回調參數", async () => {
  const previous = globalThis.location;
  globalThis.location = { href: "https://example.com/app/?page=admin&code=old" };
  try {
    let request;
    const client = { auth: { signInWithOAuth: async o => { request = o; return { error: null }; } } };
    await login(client, "custom:line-oauth");
    assert.equal(request.options.redirectTo, "https://example.com/app/?page=admin");
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});

// --- 三種身分模擬：mountAdmin 的 app_is_admin gate ---
class FakeEl {
  constructor(tag) { this.tag = tag; this.children = []; this.hidden = true; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute() {}
}
globalThis.document = { createElement: tag => new FakeEl(tag) };
globalThis.Option = class { constructor(text, value) { this.text = text; this.value = value; } };
const { mountAdmin } = await import("./admin.mjs");

const mockClient = isAdmin => ({
  rpc: async name => ({
    data: name === "app_is_admin" ? isAdmin : [],
    error: null,
  }),
  auth: { getSession: async () => ({ data: { session: null }, error: null }) },
});

test("未登入/一般會員：app_is_admin 非 true 時管理員區塊不渲染", async () => {
  for (const isAdmin of [false, null]) {
    const root = new FakeEl("section");
    await mountAdmin(mockClient(isAdmin), root);
    assert.equal(root.hidden, true);
    assert.equal(root.children.length, 0);
  }
});

test("管理員：app_is_admin true 時管理員區塊渲染並顯示", async () => {
  const root = new FakeEl("section");
  await mountAdmin(mockClient(true), root);
  assert.equal(root.hidden, false);
  assert.ok(root.children.length > 0);
});
