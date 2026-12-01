"""In-app beginner guidance. External dashboards remain user-operated."""
GUIDES={
2: ("Supabase 申請教學", """1. 開啟專案管理網站，註冊或登入 Supabase。
2. 建立自己的 Organization 與 New project，設定資料庫密碼並妥善保管，等待專案就緒。請使用獨立新專案。
3. 進入專案 Settings → General，複製 Reference ID（20 字元）；也可從 dashboard/project/ 後方取得。
4. 開啟 Access Tokens → Generate new token，名稱填 customer-install，效期建議 7 天（安裝後可撤銷）。
5. Resources：只選擇剛建立的客戶專案，不選整個 Organization 或所有專案。
6. Permissions：先選 No access，再逐一展開分類，設定以下四項：
【Project】Project settings → Read only（讀取專案資訊）。
【Database】Database → Read and write（初始化資料表、SQL、Vault 與排程）。
【Application services】Edge Functions → Read and write（部署與查驗函式）；Edge function secrets → Read and write（讀取名稱、寫入憑證）。
【Infrastructure and delivery】全部維持 No access。
【Account and organization】全部維持 No access。
其他項目也維持 No access；不需 Migrations、API keys、API key secrets、Auth、Storage 或帳務權限。本版透過 SQL query API 初始化，anon JWT 由客戶手動提供。
7. 檢查 Review 畫面，確認只有單一專案與上述四項權限。產生 Token 後立即複製，勿分享。
8. 如果收到 HTTP 403，請確認專案範圍、帳號角色及上述四項權限；權限無法直接修改時，建立替代 Token。不要改用全帳號 Legacy Token。
9. 進入 Database → Extensions，確認 pg_cron、pg_net、supabase_vault 可用；未啟用時依後台提示處理。
10. 將 Reference ID 和 Access Token 貼入本頁，點選唯讀驗證。
注意：Access Token 不是 anon key 或 service_role key。不要傳給他人。專案需具備 pg_cron、pg_net、Vault；若未啟用，請到 Database → Extensions 檢查。""",
[("開啟 Supabase 專案管理","https://supabase.com/dashboard/projects"),("申請 Access Token","https://supabase.com/dashboard/account/tokens"),("官方 Token 權限對照表","https://supabase.com/docs/guides/platform/personal-access-tokens")]),
3: ("Facebook／IG 申請教學", """1. 建立 Facebook 粉絲專頁，將 Instagram 切換為專業帳號（商業），並在 Meta Business Suite 連結粉專。
2. 到 Meta Developers 建立應用程式，加入適用的 Facebook Login、Instagram API、Webhooks 使用案例或產品。
3. 在 App settings → Basic 取得 App Secret；不要使用 App ID 代替。
4. 使用 Graph API Explorer 選自己的 App，取得使用者授權，包含 pages_show_list、pages_read_engagement、pages_read_user_content、pages_manage_engagement、pages_manage_metadata、instagram_basic、instagram_manage_comments 等適用權限。
5. 查詢 /me/accounts?fields=id,name,access_token,instagram_business_account，找到自己的粉專，複製 Page ID 與 Page Access Token；IG Business ID 取自 instagram_business_account.id。
6. IG Username 填帳號名稱（不含 @）。IG Access Token 使用同一 Facebook Login 整合路徑下可讀取及管理該 IG 帳號的有效 Token；不要混用 Instagram Login 的 Token。
7. Webhook Verify Token 可用下方產生按鈕；部署後需在 Meta Webhooks 設定 callback、相同 Verify Token，訂閱 Page feed 與 Instagram comments，並確認帳號訂閱。
正式對外使用可能需要 App Review、進階存取及商業驗證；開發模式通常僅限 App 角色及測試資產。""",
[("Meta Business Suite","https://business.facebook.com/"),("Meta Developers","https://developers.facebook.com/apps/"),("Graph API Explorer","https://developers.facebook.com/tools/explorer/"),("Meta Webhooks 文件","https://developers.facebook.com/docs/graph-api/webhooks/")]),
4: ("Threads 申請教學", """1. 建立或登入自己的 Threads 帳號。
2. 到 Meta Developers 建立支援 Threads API 的 App，設定 Threads 使用案例。
3. 在 App 的 Threads API 設定中加入測試帳號（如適用），並由該帳號接受邀請。
4. 使用 App 提供的 Token 產生流程或官方 OAuth 流程，授權 threads_basic、threads_read_replies、threads_manage_replies 等適用權限。
5. 取得 Threads 使用者 Access Token，貼入本頁；不要填 App Secret。依官方流程換取長效 Token 並注意到期時間。
其他帳號貼文搜尋能力與正式使用取決於 App 權限及審查。""",
[("Meta Developers","https://developers.facebook.com/apps/"),("Threads API 官方文件","https://developers.facebook.com/docs/threads/")]),
5: ("Telegram 申請教學", """1. 在 Telegram 開啟官方 @BotFather，輸入 /newbot，依提示設定名稱與以 bot 結尾的 username。
2. 複製 BotFather 發給你的 Bot Token，貼入本頁。
3. 開啟自己新建的 Bot，按 Start 並傳送一則訊息。
4. 使用官方 Bot API getUpdates 查詢新 Bot 的待處理訊息（須尚未設定 Webhook）。在自己電腦上使用可信的 API 工具呼叫 https://api.telegram.org/bot你的Token/getUpdates，從自己的私人訊息取得 message.from.id 與 message.chat.id，分別填入管理者 ID 與 Chat ID。不要將含 Token 的網址分享給他人。
5. Webhook Secret 可用下方產生按鈕。不要共用 Bot 或覆蓋既有 Webhook。
本安裝版建議使用私人聊天室，僅管理者操作。""",
[("開啟 BotFather","https://t.me/BotFather"),("Telegram Bot 官方教學","https://core.telegram.org/bots/tutorial")]),
8: ("驗收與排程設定", """1. 核心部署後，重新驗證 Supabase 專案。
2. 到 Supabase 專案 Settings → API Keys，找到 Legacy anon key（JWT），貼入本頁；不要使用 service_role 或 publishable key。
3. 點選四平台唯讀驗證，確認帳號及 callback。
4. Meta callback 為 https://你的專案Reference.supabase.co/functions/v1/social-webhook；到 Meta App 後台設定並完成粉專與 IG 訂閱。
5. 確認後才設定 Telegram Webhook 與停用排程。排程及自動回覆仍須實際驗收後才能啟用。""",
[("Supabase 專案管理","https://supabase.com/dashboard/projects"),("Meta App 後台","https://developers.facebook.com/apps/")])
}
