# 資料庫結構對齊紀錄（2026-12-10）

專案：sandwichdad-subscription-staging（ref kxwqhuaiplclueehyxdz）
方法：唯讀 Management API 查詢雲端 schema，與 repo `customer-app-v1` 分支
`customer-app/sql/`（19 檔）與 `customer-app/db/`（8 檔）逐一比對。
全程未對雲端寫入、未套用任何 migration、未讀取資料列內容。

配套檔案：`customer-app/supabase/migrations/20261210210000_cloud_schema_baseline.sql`
是雲端現況的 baseline 快照（23 張表、29 支函數、16 條 policy、1 個 trigger、
1 個 cron job、extensions 與 grants）。**不要把 baseline 對現有雲端重跑**；
它用於災難復原重建新專案與日後 diff。

## 雲端現況摘要

- Schema：`public` 12 張表、`app_private` 11 張表，全部啟用 RLS。
- Policy 16 條，全部只給 `authenticated` 且綁 `auth.uid()` 與會員資格；
  `app_private` 全部表與 `vip_*` 4 張表無 policy（僅 service_role / 後端可碰）。
- 函數 29 支（public 23、app_private 6），含 telegram wizard RPC。
- Trigger 1 個：`app_new_member`（auth.users insert 後建會員）。
- Cron 1 個：`app10-reply-ledger-cleanup`，每日 19:00 UTC 清 reply ledger。
- Extensions：pg_cron、pgcrypto、uuid-ossp、supabase_vault、pg_stat_statements。

## 雲端 22 個 migration 清單

| version | name | repo 對應檔 |
|---|---|---|
| 20261201142830 | app_entitlements_baseline | db/entitlements.sql |
| 20261201142845 | app_admin_payments | db/admin_payments.sql |
| 20261201143433 | app_admin_status | db/admin_status.sql |
| 20261201152744 | app06_07_tenant_rules | sql/app06-07-tenant-rules.sql |
| 20261201153313 | app06_private_credentials | sql/app06-private-credentials.sql |
| 20261201153430 | app06_oauth_state | sql/app06-oauth-state.sql |
| 20261201222807 | app06_save_verified_accounts | sql/app06-save-verified-accounts.sql |
| 20261201222845 | app06_oauth_rpc | sql/app06-oauth-rpc.sql |
| 20261201233214 | app07_read_credential | sql/app07-read-credential.sql |
| 20261201235422 | app08_preview_ledger | sql/app08-preview-ledger.sql |
| 20261202104623 | app09_patrol_keywords | sql/app09-patrol-keywords.sql |
| 20261202113800 | app08c_reply_ledger | sql/app08c-reply-ledger.sql |
| 20261202133450 | app10_post_dates_prepare | sql/app10-post-expiry.sql（部分） |
| 20261202135128 | app10_timestamp_samples | sql/app10-timestamp-samples.sql |
| 20261202135239 | app10_activate_post_expiry | sql/app10-post-expiry.sql（部分） |
| 20261202135806 | app10_enable_cron_extension | sql/app10-daily-cleanup-schedule.sql（部分） |
| 20261202140320 | app10_cleanup_reply_ledger | sql/app10-cleanup-ledger.sql |
| 20261202140322 | app10_daily_cleanup_schedule | sql/app10-daily-cleanup-schedule.sql（部分） |
| 20261202143749 | app10_telegram_member_foundation | sql/app10-telegram-binding.sql + app10-telegram-management.sql + app10-telegram-notifications.sql |
| 20261203024656 | vip_gate_storage | **無** |
| 20261203031203 | vip_resource_category | **無** |
| 20261209124840 | telegram_v5_wizard | **無** |

## 缺口：雲端有、repo 沒有

1. `telegram_v5_wizard` 全套：表 `app_private.telegram_wizard_state`、
   RPC `public.app_telegram_wizard_state`、`public.app_telegram_add_enabled`。
   這是線上 telegram-member 精靈版的 DB 依賴，遺失風險最高。
   本次 baseline 已回收其 schema 與函數定義。
2. `vip_gate_storage` + `vip_resource_category`：表 `public.vip_passwords`、
   `public.vip_rate_limits`、`public.vip_resources`、`public.vip_sessions`、
   RPC `public.vip_consume_limit`。baseline 已回收。
3. repo SQL 是「功能檔」不是 migration 歷史：檔名與雲端 migration 名稱
   不完全對應（見上表部分對應），且 `customer-app/supabase/` 原本沒有
   `migrations/` 目錄，無法用 Supabase CLI 直接重播歷史。

## 缺口：repo 有、雲端沒有（舊版殘留）

- `db/post_rules.sql` 的 `public.app_social_settings`、
  `public.app_social_credentials` 兩張表與 `account_read`、`post_read`、
  `post_write`、`settings_read`、`settings_write` 5 條 policy，
  雲端不存在（已被 app06-07 tenant rules 取代）。不要把這支檔案
  直接對雲端執行，會建出舊表與較寬鬆的 policy。
- repo 測試 SQL（`*.test.sql`、`test_*.sql`）雲端自然沒有，保留即可。

## 風險與注意事項

- 雲端目前無備份（2026-12-10 後台確認）。baseline 只能重建 schema，
  不能還原資料；種子用戶進來前應啟用備份或定期匯出。
- baseline 的 FK 有未加 schema 前綴的引用（如 `references app_social_accounts`），
  重建時依賴 search_path 含 public，屬原雲端定義原樣保留。
- baseline 含 grants 快照（含 service_role 全權限表），重建新專案後
  應重新檢視，不要把 anon/authenticated 權限放寬。
- 函數定義經掃描無硬編碼 secret/token；密鑰走 Edge Function 環境變數。

## 之後新 migration 流程建議

1. 新變更一律新增檔案到 `customer-app/supabase/migrations/`，
   命名 `YYYYMMDDHHMMSS_功能名.sql`（UTC 時間戳，與雲端 migration 格式一致）。
2. 先在分支寫 SQL 與對應 test SQL，PR 審核後才對雲端套用；
   套用後把雲端 migration version 回填到本文件或 PR 說明。
3. 不再直接在 Supabase 後台手改 schema 或函數；手改造成本次
   telegram_v5_wizard 與 vip 兩段歷史缺口。
4. `customer-app/sql/` 與 `customer-app/db/` 視為歷史功能檔封存，
   不再新增；新功能只進 `supabase/migrations/`。
5. 每次部署 Edge Function 前，確認其依賴的 RPC/表已在 migration 中。
