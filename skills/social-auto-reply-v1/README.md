# Social Auto Reply Skill V1.0 — candidate / NO_GO

FB、IG、Threads 關鍵字回覆及 Telegram 管理。三個 Function 的 shared 目錄必須保持隔離。

## 本機檢查
Windows PowerShell：powershell -ExecutionPolicy Bypass -File .\install.ps1 -ValidateOnly
需先安裝 Deno。設定範本僅供參考，實際環境變數須逐一核對；不要提交真實憑證。

## 資料庫
僅在全新隔離 Supabase 環境，依序驗證 sql/001-schema-candidate.sql、sql/002-bootstrap.sql。禁止套用至營運環境。預設關閉回覆及通知。

## 未完成
DDL 還原、憑證名稱核對、三平台真實驗收、Telegram webhook、五分鐘排程及部署腳本尚未通過。不得正式上架。
