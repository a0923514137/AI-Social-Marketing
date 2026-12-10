# 雲端對版 Baseline（2026-12-10）

2026-12-10 將 Supabase 專案 `sandwichdad-subscription-staging` 上部署的
7 支 Edge Functions 原始碼與本 repo `customer-app-v1` 分支逐一比對。
本文件記錄對版結果，作為之後部署與開發的依據。

## 雲端部署版本

| 函數 | 雲端版本 | 對版結論 |
|---|---|---|
| social-oauth | v24 | repo 較新，尚未部署 |
| line-userinfo | v19 | 一致 |
| social-webhook | v14 | repo 較新，尚未部署 |
| social-posts | v11 | 一致 |
| threads-search-preview | v11 | 兩邊分岔，雲端診斷版已回收保存 |
| vip-arsenal | v9 | repo 較新，尚未部署 |
| telegram-member | v7 | 雲端較新，已回收進 repo |

## 一致（2 支）

- `line-userinfo`：共用模組逐字節相同，index 僅 import 格式差異。
- `social-posts`：index 邏輯相同，共用模組逐字節相同。

## repo 較新、已開發未部署（3 支）

- `social-oauth`：repo 版多了授權後自動訂閱粉專 feed webhook
  （`subscribeAccount`）、`pages_manage_metadata` scope 與回傳 pageId。
  部署前注意：新 scope 可能需要會員重新授權。
- `social-webhook`：repo 版多了 Telegram 留言通知
  （`notifyComment`、`webhook-notification.mjs`、
  `app_telegram_claim_notification` RPC、`EdgeRuntime.waitUntil`）。
  部署前注意：確認對應 DB RPC 已存在於雲端。
- `vip-arsenal`：repo 版多了舊密碼路徑回 410、`/admin/confirm-payment`、
  `/member/resources`、`/member/finance` 等新路徑。
  部署前注意：repo index import 的 `./finance-payload.mjs` 是
  `bundle-finance.mjs` 產生的檔案，未產生前 repo 版無法直接部署；
  管理員判定改查 `arsenal_admins` 表，需確認雲端表結構。

不要用雲端版覆蓋這 3 支的 repo 版。

## 已回收進 repo（雲端為準）

- `telegram-member`：雲端是 wizard 精靈版（index 串 `wizard.mjs` +
  `posts.mjs`，使用 `app_telegram_wizard_state`、
  `app_telegram_add_enabled` RPC），repo 原本是舊斜線指令候選版。
  本次回收覆蓋 `customer-app/supabase/functions/telegram-member/index.ts`
  並新增 `posts.mjs`、`wizard.mjs`。
  注意：對應的 `telegram_v5_wizard` DB migration 檔案仍待補進 repo；
  在此之前不要用舊 repo 版重新部署，會把精靈版蓋掉。
- `threads-search-preview`：雲端是診斷版（讀 `app_post_rules`、查
  permissions、逐篇貼文 replies 比對關鍵字），repo 是關鍵字搜尋版，
  兩邊邏輯不同。本次將雲端診斷版保存為
  `customer-app/server/threads-diagnostic.ts`，不覆蓋 repo 的搜尋版；
  線上要保留哪個版本待產品決策，不要直接互相覆蓋。

## 部署前置注意事項

- 部署 repo 較新的 3 支前，先確認 DB 前置：Telegram 通知 RPC、
  arsenal 相關表、`finance-payload.mjs` 產生流程。
- `social-oauth` 新 scope 部署後，評估既有會員是否需重新授權。
- 雲端 index.ts 為 Deno 部署轉譯版（型別移除、import 路徑改寫、
  共用模組複製進函數包）；回收檔案保留雲端原樣，之後部署流程需處理
  「server 共用模組複製進函數包 + import 路徑改寫」的自動化。
- 本文件與回收檔案不含任何 secret/token 值；密鑰一律走環境變數。
