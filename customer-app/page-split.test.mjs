import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), "utf8");
const pub = read("index.html");
const member = read("member/index.html");
const admin = read("admin/index.html");
const app = read("app.js");
const workflow = readFileSync(
  join(here, "..", ".github/workflows/customer-app-staging-pages.yml"), "utf8");

test("公開教學頁：只有教學與試玩，沒有登入/會員/管理員區塊", () => {
  assert.match(pub, /data-page="public"/);
  assert.match(pub, /id="museOnboarding"/);
  assert.match(pub, /id="demo"/);
  assert.doesNotMatch(pub, /id="(line|google|logout|member|days|admin|patrol)"/);
  assert.match(pub, /href="member\/"/);
});

test("會員中心：登入與自己的狀態，沒有教學/試玩/管理員區塊", () => {
  assert.match(member, /data-page="member"/);
  assert.match(member, /id="line"/);
  assert.match(member, /id="member"/);
  assert.match(member, /id="days"/);
  assert.doesNotMatch(member, /id="(museOnboarding|demo|admin)"/);
  assert.match(member, /src="\.\.\/app\.js/);
});

test("管理員頁：獨立網址，只有登入與管理員區塊，noindex", () => {
  assert.match(admin, /data-page="admin"/);
  assert.match(admin, /id="admin" hidden/);
  assert.match(admin, /noindex/);
  assert.doesNotMatch(admin, /id="(museOnboarding|demo|member|days)"/);
});

test("app.js：管理員只在 admin 頁掛載，舊 /app/ 登入回調轉交會員中心", () => {
  assert.match(app, /PAGE==="admin"&&loggedIn/);
  assert.doesNotMatch(app, /if\(row\)\{try\{await mountAdmin/);
  assert.match(app, /new URL\("member\/",u\.href\)/);
  assert.match(app, /if\(PAGE!=="public"\)/);
});

test("部署 workflow：子頁有複製與觸發路徑", () => {
  assert.match(workflow, /customer-app\/member\/\*\*/);
  assert.match(workflow, /customer-app\/admin\/\*\*/);
  assert.match(workflow, /cp customer-app\/member\/index\.html site\/app\/member\//);
  assert.match(workflow, /cp customer-app\/admin\/index\.html site\/app\/admin\//);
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
