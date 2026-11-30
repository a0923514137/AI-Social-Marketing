# V38 中央開發狀態

更新日期 2026-11-28（台灣時間）。Production **NO_GO**。

## 基線與驗收範圍

- 基線為 GitHub `agent00/coordination-v38` 的 `6af831b`。原始目錄是 R132 安裝候選版，開發及整合在獨立的 V38 worktree 進行。
- `6af831b` 相對於 `cf1cd83` 只更新 `AGENTS.md`。後者的 A01 候選版 CI 已通過，沿用這份證據。[GitHub Actions 執行紀錄](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46060592448)
- 驗收範圍為本機靜態檢查及隔離模擬。雲端安裝、部署、資料庫變更、Webhook 與排程設定、真實發送均未授權。
- 整合分支 CI、實際平台和 Staging 驗收均為 **PENDING**。

## 子代理交付

| Agent | 本機分支 | 交付與驗證 |
| --- | --- | --- |
| 01 | `codex/v38-agent01` | `7d051e8`。FB／IG 在解析事件前驗證原始內容的 HMAC，2 項離線路由測試通過。部署環境的 JWT 設定與實際事件仍待驗收。 |
| 02 | `codex/v38-agent02` | `c979d8d`、退回修正 `eaf2764`。掃描標示部分覆蓋與可回覆的命中，海巡確認帳號身分，並在 Telegram 入列、認領及發送前重查閘門。5 項離線測試通過。 |
| 03 | `codex/v38-agent03` | `7991a5a`、退回修正 `650b007`、`1af47d1`。TikTok 沿用 social-worker 提供指定自有影片的唯讀留言統計，4 項離線測試通過。YouTube 預覽讀取既有頻道設定，單次發送前重查全域、頻道、環境及指定留言條件和認領有效期限，22 項離線測試通過。 |
| 04 | `codex/v38-agent04` | `ffc50da`、退回修正 `6c8fc07`。Telegram 管理回覆及舊草稿通知受發送開關控制，既有授權關鍵字操作保留。舊通知拒絕重新導向，須收到 Telegram 成功回應才回報送達。1 組離線測試的 5 個步驟通過。 |
| 05 | `codex/v38-agent05` | `18cba01`。嚴格驗證全域啟用狀態，發送前再查環境開關。2 項離線測試通過，涵蓋併發去重及關閉閘門時的零發送。 |
| 06 | `codex/v38-agent06` | `568fcec`。獨立驗收與整合程式提交 `e0c8346` 內容相符。36 項測試及另計的 5 個測試步驟通過，0 項失敗。 |

## 本機驗收命令

```powershell
deno test --cached-only --deny-net --allow-env=FB_APP_SECRET,FB_PAGE_ID,FB_PAGE_ACCESS_TOKEN,IG_BUSINESS_ACCOUNT_ID,IG_USERNAME,INSTAGRAM_ACCESS_TOKEN,SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,SOCIAL_SEND_ENABLED,SOCIAL_FB_SEND_ENABLED,R53_TELEGRAM_WEBHOOK_SECRET,R53_TELEGRAM_ADMIN_ID,R53_TELEGRAM_CHAT_ID,TELEGRAM_BOT_TOKEN,SOCIAL_TELEGRAM_ENABLED,THREADS_PATROL_ADMIN_KEY,SOCIAL_SCHEDULER_KEY,YOUTUBE_SCHEDULER_KEY,YOUTUBE_SINGLE_TEST_ENABLED,YOUTUBE_SINGLE_TEST_COMMENT_ID,THREADS_ACCESS_TOKEN,TELEGRAM_CHAT_ID supabase/functions/social-webhook/routing_test.ts supabase/functions/social-admin/index_test.ts supabase/functions/shared/social_test.ts supabase/functions/social-worker/threads_safety_test.ts supabase/functions/social-worker/tiktok_test.ts supabase/functions/social-worker/youtube_test.ts supabase/functions/social-worker/youtube_gate_test.ts
deno check --cached-only supabase/functions/social-webhook/index.ts supabase/functions/social-admin/index.ts supabase/functions/social-worker/index.ts
git diff --check codex/v38-baseline HEAD
```

Agent 00 在整合提交 `e0c8346` 上完成三個入口的型別檢查及 Git 差異檢查，結果通過。

## 發行待驗收

- TikTok 目前提供預覽統計。真實帳號授權、留言讀取及回覆整合待驗收。
- YouTube 預覽保留既有資料庫配額記帳。全新頻道未提供基準且沒有設定列時，以該次請求時間為基準。真實單次發送及 Staging 排程待驗收。
- FB／IG 的真實 Webhook 收件及部署環境 JWT 設定、Threads 平台讀取與回覆、Telegram 真實通知與既有候選資料庫結構相容性待驗收。
- 併發認領與不確定送達已用模擬驗證。實際資料庫併發待驗收。平台 HTTP 呼叫一旦開始，資料庫開關無法撤回該請求。
- 本機整合工作使用 `codex/v38-agent00`。本輪無新 Edge Function、SQL 或 Supabase 設定差異，無推送、部署、資料庫變更或真實發送。

## 第二輪整合

基線 `66404e2`。整合分支 `codex/v38-agent00`。Production **NO_GO**。

- 既有候選 workflow 在整合分支 push 時執行四平台回覆與 Telegram 驗證。TikTok 唯讀預覽另有獨立工作，無安裝或部署步驟。
- 第一次雲端驗證中，TikTok 預覽通過。四平台工作發現 YouTube 的等長關鍵字排序依執行環境而異，已退修。[首次 CI 紀錄](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46091529557)
- 受控回覆依平台設定單一留言 ID。FB 與 IG 的簽章 Webhook 從已驗證事件取留言 ID。IG worker 的 `run` 另要求請求提供同一 `comment_id`。Threads `scan` 使用本次執行開始時設定的目標。YouTube `run` 保留專屬目標與頻道限制。
- 候選共用 schema 仍在 `integration-candidate/migrations`，須經授權後於隔離 Staging 核對匯入與部署版本。全新安裝流程尚未納入該候選 SQL。真實資料庫併發、Webhook、平台權限和發送均待驗收。
- 第二次雲端驗證確認修正後的四平台工作與獨立 TikTok 工作均通過。共用候選規則保留指定貼文優先，其次最長關鍵字，等長時優先採留言裡最早出現的關鍵字。[排序修正後的 CI 紀錄](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46091781275)

| Agent | 本機分支與提交 | 第二輪交付 |
| --- | --- | --- |
| 01 | `codex/v38-r2-agent01`，`3addb2c`、退修 `b67ad1a` | 新舊 Meta Webhook 每批固定同一測試留言。舊版 FB 發送前重查專屬控制與 Telegram 共用開關。IG worker 檢查請求目標，Webhook 與 worker 共用永久防重。 |
| 02 | `codex/v38-r2-agent02`，`b459e79` | Threads 掃描只認領該次指定留言，預覽與原排程介面保留。 |
| 03 | `codex/v38-r2-agent03`，`1dda553`、退修 `274cb38` | YouTube 只為指定留言評估與防重查詢，並與其餘三平台共用固定的關鍵字排序。 |
| 03（TikTok） | `codex/v38-r2-tiktok`，`d01ff33` | 修正唯讀留言 API 分頁參數為 `max_count`。實際帳號授權、回應驗證及回覆整合獨立待辦。[官方留言 API](https://business-api.tiktok.com/portal/docs/get-comments-on-an-owned-video/v1.3) |
| 04 | `codex/v38-r2-agent04`，`172246b` | Telegram `/off` 在通知前關閉共用開關，Bot Token 缺失或通知錯誤仍可暫停。關鍵字管理區分全域與指定貼文。 |
| 05 | `codex/v38-r2-agent05`，`cdb5c95` | FB、IG、Threads 共用閘門在認領與發送前核對精確留言 ID。既有永久唯一鍵保留。 |
| 06 | `codex/v38-r2-agent06-final`，驗收內容對齊 `a85da18` | 四平台與 Telegram 44 項離線測試及另計 7 步驟通過。TikTok 獨立 4 項通過。四個入口的型別檢查通過。 |

雲端驗證僅執行型別檢查及禁止網路的模擬測試。沒有新增 Edge Function、套用 SQL、執行部署或發送。

整合程式提交 `a85da18` 的 GitHub CI 已完成，`v38-integration` 與 `v38-tiktok-preview` 均通過。驗收沿用該提交的 workflow 測試清單及環境變數允許清單，本機另加 `--cached-only`。[第二輪最終 CI](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46091960909)

Staging 須驗證平台 Webhook、排程及實際資料庫契約。舊版 Meta Webhook 仍讀取舊版模板，共用關鍵字驗收應由統一 Webhook 入口處理。兩個入口若同時接收同一 Facebook 留言，永久認領可防重複發送，但先取得認領的入口會決定所用模板。客戶安裝流程與實際路由仍為 **PENDING**。

## 第三輪 Staging 整合驗收

2026-11-30（台灣時間），基線 `34caaf5`。目標僅為 `sandwichdad-social-staging`（`vnvrkbeyrhatbnjhglmv`）。Production **NO_GO**。

### 雲端唯讀實證

- 既有三個 Function 均為 ACTIVE。讀得 `social-webhook v36` 與 `social-admin v38` 的 gateway JWT 驗證關閉，`social-worker v38` 開啟。部署內容尚未包含本機候選版的共用目標閘門及固定關鍵字排序。Staging Function 清單無舊 `meta-webhook`。
- 共用規則、開關及認領相關資料表與 RPC 已存在。SQL 定義使用列鎖及 `ON CONFLICT DO NOTHING`，認領主鍵分別為平台／留言及頻道／留言。已核對 RLS 與服務角色權限，尚未執行實際併發測試。
- 共用資料庫開關單列為 **開啟**，舊版 FB／IG／Threads 資料庫開關與 YouTube 頻道發送開關為關閉。Staging 環境發送變數的值未驗證。
- Threads 每五分鐘走 `social-worker / threads_scan / scan_preview`。已確認 Cron 使用 gateway Bearer JWT 與應用層排程金鑰的 Vault 引用。IG、Threads、YouTube 最近 Cron 均回報成功。Edge 近 24 小時 862 筆 Worker POST 均為 HTTP 200，現有紀錄無法將每筆回應歸入特定排程或證明預覽結果。
- YouTube 預覽會記錄 Supabase 配額。本輪未手動觸發 Cron、Webhook、管理指令或平台 API，亦未重新驗證已通過的 Token 授權。

### 本機修正與獨立驗收

| Agent | 分支與提交 | 結果 |
| --- | --- | --- |
| 01 | `codex/v38-r3-agent01`，`8cc0e62` | 候選版 FB／IG 回覆只走統一 `social-webhook`。舊入口保留簽章收件且零外部呼叫，IG Worker 保留預覽。 |
| 02 | `codex/v38-r3-agent02`，基線 `34caaf5` | Staging 現有 Threads 預覽排程與路由相符，無需修改。另兩個啟用中的工作為 `instagram_patrol / preview` 與 `youtube_poll / preview`。 |
| 03 | `codex/v38-r3-agent03`，`d1ac33e` | YouTube 確認送達收據寫入後才回報送達。收據不確定時保留認領供查證，避免重發。 |
| 04 | `codex/v38-r3-agent04`，基線 `34caaf5` | Staging 管理入口 v38 尚未包含候選版的通知與 `/off` 解耦，也未套用候選版 Telegram 通知開關。唯讀驗證完成，沿用第二輪模擬結果。 |
| 05 | `codex/v38-r3-agent05`，基線 `34caaf5` | Staging schema、角色權限、認領 RPC 與唯一鍵的唯讀結構驗收通過。 |
| 06 | `codex/v38-r3-agent06-final`，`596bc8f` | 4 項 Meta 及 17 項 YouTube 離線測試通過，受影響入口的型別檢查與 Git 差異檢查通過。Agent 00 依審查補上客戶文件的舊版收件與新版回覆差異。 |

整合程式提交 `596bc8f` 已推送，GitHub CI 通過。本輪沒有部署、變更資料庫、調整排程或 Webhook，以及任何真實發送。[第三輪 CI](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46342963418)

### 一次性 Staging 授權範圍

- 在已核對的 Staging 先關閉社群及 Telegram 外送閘門，將共用資料庫開關設為關閉並維持關閉。僅更新既有 `social-webhook`、`social-worker`、`social-admin`，保留現有 gateway JWT 驗證設定。
- 核對現有 Meta App 的 FB／IG 訂閱與統一 callback。只有發現偏差時才修正 callback；保留三項現行預覽排程。使用既有設定及零發送驗收。
- 只在獲授權的隔離測試資料上，驗證 Telegram 關鍵字與 `/off`、原子認領及併發，清理測試資料。現有 schema 結構相容，本輪沒有待套用的 migration。禁止真實發送，禁止改動 Production。

## 第四輪 Staging 線上整合驗收

基線 `20fcbc7`。範圍僅限 `sandwichdad-social-staging`。Production **NO_GO**。本輪沿用先前四平台 HTTP 200、真實外送零則的預覽證據。

- Staging 目前為 `social-webhook V37`、`social-admin V39`、`social-worker V39`。Agent 00 逐檔比對三個部署套件的 20 個來源檔，與基線內容相符（正規化換行）。Gateway JWT 設定依序為關、關、開。
- FB／IG 的 v37 已部署，部署後觀察窗內無兩平台事件，Meta 訂閱與 callback 尚無平台側證據。
- 既有 YouTube 排程回應顯示 HTTP 200、掃描 38 筆、1 筆共用規則候選、0 次發送及 0 次補登。候選與目前的啟用全域規則及回覆內容相符。真實送出保持停用。
- Staging 實際 RPC 在開關關閉時拒絕 FB、IG、Threads 及 YouTube 測試認領，正式表零筆測試認領。隔離表驗證重複寫入為零，測試表已清除。連線工具未觀察到兩個交易重疊，實際併發仍待驗收。

| Agent | 工作分支與提交 | 驗收結果 |
| --- | --- | --- |
| 01 | `codex/v38-r4-agent01`，基線 `20fcbc7` | 11:03:31–11:28（台灣時間）看不到 v37 FB／IG 入口請求或處理計數。Meta 端訂閱與 callback 須從現有管理入口核對，兩平台真實收件均待證。 |
| 02 | `codex/v38-r4-agent02`，`ac8a60a` | 最多 2 頁貼文及每篇 2 頁留言，最多 43 次 Graph GET，沿用 25 秒 Graph 期限。游標僅送往固定端點，保留單一目標與永久認領。新增僅含計數的預覽覆蓋紀錄。 |
| 03 | `codex/v38-r4-agent03`，基線 `20fcbc7` | 11:29 YouTube 既有回應與排程時間／格式相符，無儲存的直接請求 ID 關聯。候選比對實際共用規則，發送認領為零，頻道發送關閉。 |
| 03（TikTok） | `codex/v38-r4-tiktok`，`a102ce6` | 讀取結果含另一影片的 ID 時回報不符。5 項離線測試通過。已獨立推送，未併入這次 Worker。 |
| 04 | `codex/v38-r4-agent04`，基線 `20fcbc7` | Staging RPC 在隔離交易中驗證新增、重送、編輯、列表、刪除及 `/off`。首次 JSONB 檢查已更正後通過。已回滾及查核零測試資料，外送閘門保持關閉。驗收範圍為 SQL RPC。 |
| 05 | `codex/v38-r4-agent05`，基線 `20fcbc7` | 實際關閉閘門測試零認領。兩個不同連線先後寫入隔離複製表，第二次零筆。環境未觀察到實際重疊，真正併發仍待驗收。 |
| 06 | `codex/v38-r4-agent06` | Threads 6 項及獨立 TikTok 5 項離線測試通過。重新下載查核 Worker v40 的 10 個檔案均與 `c89c820` 相同，JWT 持續開啟。 |

整合程式 `c89c820` 已推送，CI 通過。在既有 Staging 授權內只更新了 `social-worker`，11:30:58 已升為 ACTIVE v40。保留 Webhook v37、Admin v39 及原排程，沒有新增 Function 或真實發送。[第四輪 CI](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46347469034)

11:35（台灣時間）既有 Threads 排程自然執行。僅讀取現有 `pg_net` 回應與 Edge 記錄，確認 v40 HTTP 200、2 頁貼文、20 頁留言回應、34 則留言、20 則命中、0 次掃描失敗及 0 次發送。上一輪同時段基準亦掃描 34 則。分頁已在實際環境運作，覆蓋仍標示 partial，本次樣本未證明增加留言覆蓋。

其餘待驗收限現有 Meta 管理入口的 callback 與訂閱確認、開關維持關閉時的 FB／IG 自然收件、Telegram HTTP 路由與可實際重疊的兩條 Staging 資料庫連線。TikTok 獨立分支的現有帳號驗證尚待完成。未手動觸發既有預覽，未變更排程或 Webhook，未啟用外送或執行真實發送。

## 第五輪 Staging 剩餘驗收

基線 `0fd5284`。範圍僅限 `sandwichdad-social-staging`。Production **NO_GO**。未重新執行 Threads、YouTube 或 TikTok 的平台預覽。

- Agent 01（`codex/v38-r5-agent01`）在瀏覽器操作被停止後結束 Meta 查核。大富 Meta App 的 callback、Facebook `feed` 與 Instagram `comments` 訂閱均待核對。無設定偏差的直接證據，本輪無 Meta 變更或權杖重驗。
- Agent 04（`codex/v38-r5-agent04`）以不帶密鑰的合成 POST 驗證已部署的 `social-admin` 回傳 HTTP 401 `unauthorized`。未讀取密鑰、呼叫 Bot API 或觸發資料庫操作。第四輪 SQL 驗收沿用。已授權身分的 HTTP 路由、管理者拒絕案例、關鍵字操作及 `/off` 仍待安全憑證路徑與部署通知閘門關閉證據。
- Agent 05（`codex/v38-r5-agent05`）與 Agent 00 在 Staging 專用隔離 schema 複製正式認領表的唯一鍵，以兩個獨立連線執行同鍵的 `INSERT ... ON CONFLICT DO NOTHING`。共用認領第一筆保留，第二條交易等待 16.002 秒後新增 0 筆，另由 `pg_stat_activity` 確認 `transactionid` 等待。YouTube 認領第一筆保留，第二條交易在第一條持鎖期間開始，約 8.534 秒後新增 0 筆。兩組各只留下 1 筆隔離資料，隨後完整清理。第一次計時的投影順序不足以證明等待，已改用實體化結果後再取時間。沒有對正式認領表執行正向認領，也沒有開啟開關。
- Agent 06（`codex/v38-r5-agent06`）獨立驗證共用認領確有兩個活躍連線及一個交易鎖等待。清理後，隔離 schema 已不存在，兩張正式認領表的這批合成測試鍵均為 0 筆，共用開關一列且關閉。停用時的正式 RPC 拒絕沿用第四輪實證。未部署、未新增 Function、未真實發送，Production **NO_GO**。

一次性待授權僅兩項。其一，恢復現有大富 Meta App 管理畫面的唯讀查核，確認 callback 及兩項訂閱。其二，由現有 Staging 操作者使用既有安全憑證路徑，確認所有外送閘門關閉，再准許使用隔離資料補做 Telegram 正向 HTTP 驗收。無需提供新帳號或在聊天中傳送密鑰。

## Agent 00 接管紀錄｜2026-11-30

- 已直接讀取 `AGENTS.md` 與本中央紀錄，並查詢 Staging Edge Functions：`social-webhook v37`、`social-admin v39`、`social-worker v40` 均 ACTIVE。
- 沿用第五輪隔離雙連線防重及第四輪 Telegram SQL RPC 驗收，不重做；未將 CI、HTTP 200 或預覽當作真實回覆成功。
- 下一交付順序：① FB/IG 真實 Webhook 收件與指定留言單次回覆；② Telegram 管理者正向 HTTP 操作；③ Threads/YouTube 指定留言單次回覆；④ TikTok 授權與留言串接。
- 本次僅進行現況讀取與紀錄更新；沒有部署、修改資料庫、開關、排程或真實發送。Production NO_GO。整體 82% 與各平台百分比暫沿用交接估算，不代表可用性驗收。
- 本對話無獨立子 Agent 啟動工具，未聲稱已平行派工。真實發送及正式啟用仍需明確授權。

### FB/IG 單次發送授權續接
已取得必要 Staging 修復部署及 FB/IG 各一則指定留言真實回覆授權。統一 Webhook 要求精確目標 ID、環境閘門及資料庫 activation。缺少指定留言 ID，且目前連接工具無 Meta 管理介面或 Edge Secrets 設定能力。未發現具體程式缺陷，不做無效部署。無發送、無開關變更，Production NO_GO，進度估算不變。

### Agent 00｜FB 目標粉專更正
使用者確認正確目標粉專 ID 為 61597062683171，取代舊開發紀錄 1372124255993564 作為目標設定。實際 Edge Secrets、Page Token 歸屬、Meta 訂閱與 IG 綁定尚未核實或修改。優先核對並修復設定一致性，保留既有 Function 與發送限制，Production NO_GO。

### 2026-11-30｜自然留言驗收
使用者確認 FB/IG 均已留言。Staging 實際日誌 UTC 04:48:36 IG HTTP 200，accountEntries=1, commentEvents=1, eligibleEvents=1, matched=1, sent=0, uncertain=0。04:48:45 IG 第二事件 eligibleEvents=0。查詢最近24小時匹配 Webhook 日誌未見 FB 事件。IG 自然事件與規則命中 PASS，真實發送未驗收；FB 優先核對正確粉專 subscribed_apps/feed。無部署或發送變更，Production NO_GO。

### 2026-11-30｜Meta API 實際帳號及 FB 輪詢證據
使用者提供 Graph API Explorer 回傳：me.id=1372124255993564，name=三明治大叔ai保命術，link=https://www.facebook.com/1372124255993564，instagram_business_account.id=17841402364308570，username=sandwichdadhelp。更正先前目標 ID 紀錄，API 使用 1372124255993564；61597062683171 不作 API 設定。subscribed_apps 回傳 App 1678773680381831/feed。me/posts 成功讀取貼文 1372124255993564_2394578218023715 及三則自動化留言。FB 自然 Webhook 未見事件；建議沿用 social-worker 實作唯讀輪詢，再驗收指定單次發送。尚未修改程式、部署或發送；Production NO_GO。

### FB polling delivery candidate
Commits beae9e5 and f0319f6 connect existing facebook_preview polling to shared deliver/atomic claim for explicit run mode, restricted to Staging and exact configured comment ID, scheduler authorization and existing activation/send gates. Preview remains read-only. No runtime tests, deployment, cron or sends performed. Candidate not accepted; verify with mocked Graph/DB and actual staging read before deployment. Production NO_GO.

### FB Graph 輪詢最終驗收

- 基線 `fbd6214`，程式提交 `3bd38b0`。沿用 `social-worker` 與共用關鍵字、固定回覆及 `deliver()`。透過 Graph `me/posts` 展開每篇的留言，最多 5 篇、每篇 5 則。只處理設定粉專的貼文，分頁超限標示 partial。唯讀統計可納入缺少作者的命中，實際回覆則要求作者與時間皆可驗證。
- Agent 01 核對 Meta 欄位展開與分頁契約。Agent 06 獨立複驗 3 項 Deno 模擬測試，涵蓋巢狀 Graph 讀取、指定回覆、收據、重跑不再回覆，以及錯誤目標、歷史留言、缺少作者和開關關閉。Worker 型別檢查及 GitHub CI 通過。[CI 紀錄](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46371446519)
- 只更新既有 Staging Worker v44 至 v45，JWT 保持開啟。重新下載的 10 個來源檔與 `3bd38b0` 一致，其他平台的處理模組未變更。
- Staging v45 唯讀請求 `2663` 回傳 HTTP 200，未逾時。實際掃描 2 篇貼文、1 則留言、1 則關鍵字命中、0 則發送。該則留言缺少可驗證作者，僅納入預覽統計。
- 缺少新鮮且明確指定的留言 ID。可驗收目標須位於掃描範圍，作者可辨識且非粉專本人，並符合啟用時間。未嘗試真實發送，無回覆 ID，真實重跑防重待驗收。共用資料庫及舊 FB 發送開關均經查證為關閉，本輪未改動環境值。
- 五分鐘排程草案為 `*/5 * * * *`，使用原 Worker URL、Vault 的 `SOCIAL_ANON_KEY` 與 `SOCIAL_SCHEDULER_KEY`，JSON payload `{"task":"facebook_preview","mode":"preview"}`。認證值留在 Vault。Staging 無啟用中的 FB 輪詢排程，未建立或啟用新排程。
- FB 完成度 80%（十項任務完成八項，尚缺真實回覆及真實重跑）。整體沿用前次約 82% 的交接估算。Production **NO_GO**。

### FB 缺少作者欄位的受控處理

- 基線 `9789dc9`，程式 `847516a`，Staging 既有 `social-worker` 升為 v46。部署後逐檔核對，JWT 維持開啟，其餘 9 個套件來源檔相符。
- 作者 ID 是粉專，或留言 ID 命中 FB 認領表的已記錄回覆 ID，均排除。認領表讀取失敗時停止處理。沒有作者和紀錄的留言仍可統計，無法從這些資料確認舊手動回覆是自家發出。
- 作者未知只允許已認證的 Staging `run` 請求明確指定一個與設定一致的測試留言。既有發送閘門、嚴格啟用時間及 `deliver()` 原子認領都適用。未增加常態發送或排程。
- 4 項離線測試、型別檢查、Agent 06 獨立複驗及 GitHub CI 通過。Staging v46 唯讀請求 `2668` 回傳 HTTP 200，掃描 2 篇貼文與 1 則無作者留言，命中 1 則，發送 0 則。共用開關已確認關閉。本輪無真實回覆，Production **NO_GO**。[CI 紀錄](https://github.com/a0923514137/AI-Social-Marketing/actions/runs/46372320449)

### FB v46 指定留言真實回覆驗收（未通過啟用時間）

- Staging `social-worker` v46 ACTIVE，JWT 開啟。指定 FB 留言 `122094666429568756_1895343798328806`，關鍵字「自動化」，建立於 2026-11-30 15:19:50（台灣時間）。唯讀查核時正式認領為 0 筆。
- 共用發送開關為關閉。資料庫保留 2026-11-27 13:18:05（台灣時間）的舊啟用時間。已核對部署中 RPC，正常從關閉切換為開啟時，啟用時間會重設為當下，留言須嚴格晚於該時刻。查核時已為 15:21:33，因此指定留言無法在正常啟用後通過。未變更或回填基準。
- 發送開關維持關閉，零認領、零真實發送、無 Meta 回覆 ID。真實重跑去重尚未驗收。本輪未修改部署、常態排程或憑證。Production **NO_GO**。
