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
5. 將 Graph API Explorer 取得的 Facebook 使用者 Token 貼入本頁「讀取粉專及綁定 IG」，選擇自己的粉專，軟體自動填入 Page ID、Page Token、IG ID、Username 及候選 IG Token。若超過 100 個粉專，請使用手動欄位。
6. IG Username 填帳號名稱（不含 @）。IG Access Token 使用同一 Facebook Login 整合路徑下可讀取及管理該 IG 帳號的有效 Token；不要混用 Instagram Login 的 Token。
7. Webhook Verify Token 可用下方產生按鈕；部署後需在 Meta Webhooks 設定 callback、相同 Verify Token，訂閱 Page feed 與 Instagram comments，並確認帳號訂閱。
正式對外使用可能需要 App Review、進階存取及商業驗證；開發模式通常僅限 App 角色及測試資產。""",
[("Meta Business Suite","https://business.facebook.com/"),("Meta Developers","https://developers.facebook.com/apps/"),("Graph API Explorer","https://developers.facebook.com/tools/explorer/"),("Meta Webhooks 文件","https://developers.facebook.com/docs/graph-api/webhooks/")]),
4: ("Threads 申請教學", """1. 建立或登入自己的 Threads 帳號。
2. 到 Meta Developers 建立支援 Threads API 的 App，設定 Threads 使用案例。
3. 在 App 的 Threads API 設定中加入測試帳號（如適用），並由該帳號接受邀請。
4. 使用 App 提供的 Token 產生流程或官方 OAuth 流程，授權 threads_basic、threads_read_replies、threads_manage_replies 等適用權限。
5. 取得 Threads 使用者 Access Token，貼入本頁並按「驗證 Threads 帳號」；不要填 App Secret。依官方流程換取長效 Token 並注意到期時間。
其他帳號貼文搜尋能力與正式使用取決於 App 權限及審查。""",
[("Meta Developers","https://developers.facebook.com/apps/"),("Threads API 官方文件","https://developers.facebook.com/docs/threads/")]),
5: ("Telegram 申請教學", """1. 在 Telegram 開啟官方 @BotFather，輸入 /newbot，依提示設定名稱與以 bot 結尾的 username。
2. 複製 BotFather 發給你的 Bot Token，貼入本頁。
3. 開啟自己新建的 Bot，按 Start 並傳送一則訊息。
4. 按本頁「取得私人聊天室及管理者 ID」，選擇自己的私人帳號，軟體自動填入兩個 ID 及產生 Webhook Secret。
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

# Each step is guidance, not a claim that external settings have been verified.
META_STEPS=[
("1/6 帳號準備","登入 Facebook，確認你有粉專完整控制權。IG 切換商業帳號，在 Business Suite 設定的帳號或連結帳號區域連結同一粉專。確認兩個帳號都屬於自己。",[("開啟 Business Suite","https://business.facebook.com/")]),
("2/6 建立 App","登入 Meta Developers → My Apps → Create App。填寫名稱及聯絡信箱，依後台提供的使用案例選擇支援 Facebook 粉專管理及 Instagram API with Facebook Login 的配置。不要選只有 Instagram Login 的路徑。建立後到 App settings → Basic，按 Show 取得 App Secret，貼入下方欄位。介面依帳號及 App 類型而異。",[("建立 Meta App","https://developers.facebook.com/apps/")]),
("3/6 勾選權限","開啟 Graph API Explorer，右側 Meta App 選剛建立的 App，User or Page 選 User Token。Add a Permission 逐一加入：pages_show_list、pages_read_engagement、pages_read_user_content、pages_manage_engagement、pages_manage_metadata、instagram_basic、instagram_manage_comments。按 Generate Access Token，登入並允許指定粉專及 IG。若權限未出現，回 App 後台確認使用案例及存取層級，不要改用其他 App。",[("開啟 Graph API Explorer","https://developers.facebook.com/tools/explorer/")]),
("4/6 自動取得帳號","複製 Explorer 的使用者 Token（不是 App Token），貼到下方使用者 Token 欄位，按讀取粉專及綁定 IG，再選自己的粉專。軟體填入五項帳號資料及驗證金鑰。若找不到粉專，檢查完整控制權、IG 綁定及授權範圍。候選 IG Token 仍須驗證；短效 Token 須依官方流程換長效。",[("檢查 Token","https://developers.facebook.com/tools/debug/accesstoken/")]),
("5/6 Webhook（核心部署後）","先完成 Threads、Telegram 及核心部署，再回 Meta App Webhooks 設定。使用下方複製 Callback URL 與 Verify Token 按鈕，貼入後台並驗證。Page 訂閱 feed，Instagram 訂閱 comments；另確認粉專及 IG 資產訂閱。App 層訂閱不等於資產已訂閱。尚未部署時不要按 Meta 驗證。",[("Meta App 後台","https://developers.facebook.com/apps/"),("Webhook 官方文件","https://developers.facebook.com/docs/graph-api/webhooks/")]),
("6/6 驗收","到功能驗收頁執行四平台唯讀驗證。身分驗證成功不等於留言回覆成功；正式啟用前須以測試留言確認讀取、關鍵字比對、一次回覆及去重。開發模式及 App Review 可能限制非 App 角色使用。",[])
]

THREADS_STEPS=[
("1/6 建立 Threads 帳號","手機下載 Threads 或開啟官網，依畫面登入自己的帳號。確認能查看自己的個人檔案及發文。",[("Threads 官網","https://www.threads.com/")]),
("2/6 建立應用程式","開啟 Meta Developers → My Apps → Create App。依畫面選擇 Threads API 使用案例，填寫 App 名稱及聯絡信箱。若既有 App 支援新增 Threads 使用案例，也可使用自己的既有 App。不要選別人的 App。",[("開啟 Meta App 後台","https://developers.facebook.com/apps/")]),
("3/6 加入測試帳號","在自己的 App 找到 App roles 或 Threads API 測試帳號設定，加入自己的 Threads 帳號。切換至該 Threads 帳號，在設定中的網站權限或邀請區域接受邀請（若後台要求）。若看不到邀請，確認登入的是同一帳號。",[("Threads 官方文件","https://developers.facebook.com/docs/threads/")]),
("4/6 取得授權","在 App 的 Threads API 設定或官方 Threads API Explorer 選擇自己的 App，依畫面產生使用者 Token。基本權限：threads_basic（讀取帳號）、threads_read_replies（讀取留言）、threads_manage_replies（管理留言）；發文或回覆如需 threads_content_publish，依官方文件及 App 實際權限加入。若權限未顯示，先確認 App 使用案例與角色。",[("Threads API 文件及授權流程","https://developers.facebook.com/docs/threads/")]),
("5/6 長效 Token","依官方文件的 Access Tokens 流程將有效短效使用者 Token 換成長效 Token。此版本不代為交換或更新 Token。請記錄到期日，不要將 App Secret 或 Token 傳給他人。將長效使用者 Token 貼入下方欄位。",[("Threads API 官方文件","https://developers.facebook.com/docs/threads/")]),
("6/6 驗證帳號","按下驗證 Threads 帳號，確認顯示自己的 username 與 ID。失敗時檢查 Token 到期、帳號角色及授權。身分驗證不等於留言回覆或搜尋權限通過；其他帳號搜尋可能需要額外權限及 App Review。",[])
]
TELEGRAM_STEPS=[
("1/6 下載 Telegram","第一次使用：在手機 App Store 或 Google Play 搜尋 Telegram，或從官方網站選擇手機版本。建議先用手機註冊，電腦版可稍後登入。Telegram 是本系統的管理通知工具，不是給一般客戶使用的聊天室。",[("官方下載入口","https://telegram.org/apps")]),
("2/6 註冊及登入","開啟 Telegram，選擇國家與手機號碼，台灣選 +886，手機號碼去掉開頭的 0。依畫面輸入驗證碼及名稱；如要求其他驗證，依官方提示完成。不要把登入驗證碼或兩步驗證密碼交給任何人。",[("Telegram 官方常見問題","https://telegram.org/faq")]),
("3/6 建立自己的機器人","開啟官方 @BotFather（確認帳號名稱），按 Start，傳送 /newbot。依提示輸入機器人顯示名稱，例如 我的社群助手，再輸入尚未被使用且以 bot 結尾的 username，例如 my_social_helper_bot。名稱被占用就換一個。",[("開啟官方 BotFather","https://t.me/BotFather")]),
("4/6 貼上 Bot Token","BotFather 建立成功後會提供 HTTP API Token，格式通常是數字、冒號及一串英數字元。只複製 Token 本身到下方 Bot Token 欄位，不要貼整段訊息。若外洩，使用 BotFather 撤銷並重新取得。",[]),
("5/6 取得管理者 ID","點選下方開啟自己的 Bot，確認是剛建立的機器人，按 Start，再傳送一則測試訊息。回到安裝精靈，按取得私人聊天室及管理者 ID，選擇自己的帳號。軟體自動填入兩個 ID 及金鑰。若沒有訊息，確認已傳送給自己的 Bot；若已有 Webhook，請使用新 Bot，不要刪除舊設定。",[]),
("6/6 確認設定","確認管理者 ID 與 Chat ID 已填入，Webhook Secret 已產生。只使用自己的私人聊天室，不選陌生帳號。完成核心部署後，到功能驗收頁設定 Telegram Webhook；目前不自動發送通知或啟用排程。",[])
]
