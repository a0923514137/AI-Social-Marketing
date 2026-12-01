# 客戶買斷 V1 開發前審查
狀態 NO_GO。只限獨立分支，原系統不修改。
## 強制規則
G1 盤點 → G2 規劃 → G3 審查 → G4 開發。相依性未完整不得修改執行程式。
## 已核定範圍
FB/IG 關鍵字回覆、Threads 五分鐘掃描及回覆、三平台留言通知、Telegram 八選單、共用關鍵字。排除舊 patrol、discovery、YouTube、TikTok。
## 核心相依性
admin: JWT false; Telegram webhook secret, admin ID, chat ID, bot token, SOCIAL_TELEGRAM_ENABLED; RPC social_admin_event → social_admin_apply → social_keyword_key; social_keywords, social_notification_switch, social_reply_switch, social_admin_drafts, social_admin_updates.
webhook: JWT false; FB_WEBHOOK_VERIFY_TOKEN, FB_APP_SECRET, FB_PAGE_ID, FB_PAGE_ACCESS_TOKEN, IG_BUSINESS_ACCOUNT_ID, INSTAGRAM_ACCESS_TOKEN, IG_USERNAME; SOCIAL_SEND_ENABLED; Telegram notification settings; RPC social_rules, social_reserve_reply; reply/notification ledger and switches.
worker: JWT true; SOCIAL_SCHEDULER_KEY, THREADS_ACCESS_TOKEN, SOCIAL_SEND_ENABLED; same notification settings and reply RPC. Cron every 5 minutes, Vault legacy anon JWT and scheduler key. All three use injected SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
## 待修正設計
1. Remove excluded worker dispatch/imports and modules; do not add obsolete tables/RPC.
2. Preserve distinct shared modules per bundle by separate deployment workspace; verify relative imports and JWT.
3. Install master send enabled only after explicit acceptance; DB switch remains off by default. Telegram on/off controls DB switch; master emergency stop documented.
4. Validate credentials and target project before any write; fresh-project-only or resumable versioned schema with exact fingerprint, never silently skip existing tables.
5. Use secure temporary credential handling; avoid logging token URLs and SQL secrets; validate scheduler and Telegram keys before deployment. Register Telegram webhook only after confirming ownership and no conflicting URL.
6. Meta app setup/subscriptions and permissions are manual prerequisites. Verify actual FB/IG external comment and Threads scan.
7. Notification independence: rules query failure must not suppress unrelated notification; review timestamp and self-filter behavior.
8. Schedule must be customer-specific, idempotent, and not enabled until setup ready.
## 驗收
Fresh isolated DB schema/RPC/permissions; compile all bundles; no owner IDs/data; 8 menu actions; real external comment each platform; keyword match/nonmatch; self/duplicate suppression; notification and reply switches independent; old comments excluded; restart/resume; ZIP whitelist and checksum.
## Gate
G2 scope confirmed. G1 core dependency mapping done, remaining complete source review, actual platform prerequisites, installer security and test environment. G3 not passed. No runtime edits authorized by this report.
