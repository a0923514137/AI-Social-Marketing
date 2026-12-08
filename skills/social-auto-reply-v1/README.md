# AI 社群關鍵字自動回覆技能 V1.0（候選版 / NO_GO）
Windows PowerShell，需 Deno、Supabase CLI、Docker Desktop。
1. 解壓縮 ZIP，進入目錄，執行 install.ps1 -ValidateOnly。
2. 確認本機沒有其他 Supabase 測試服務占用預設連接埠，再執行 install.ps1 -LocalTest。此模式建立獨立暫存工作目錄、產生 migration、整理三個 Function 並啟動本機服務；不連結雲端。
3. 在該工作目錄設定本機 Function 環境變數，參考 .env.example。SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY 由本機平台提供。保持兩個發送開關 false。勿提交憑證。
4. Windows 排程腳本 schedule.ps1 僅允許 loopback Worker 的 scan_preview；先設定使用者環境變數 SOCIAL_SCHEDULER_KEY，與本機 Function 相同，再使用 -WorkerUrl http://127.0.0.1:54321/functions/v1/social-worker 測試。成功後加 -Register 建立五分鐘排程，-Remove 移除。
5. 停止測試：在安裝器輸出的工作目錄執行 supabase stop。
尚未完成本機完整端點驗收、雲端安裝、正式排程及 VIP 下載隔離。禁止正式上架。
