# C02 可行性審查
NO_GO；文件審查非實測。
API-first：Supabase Management API 官方支持 multipart Function deploy，優先避免客戶安裝 CLI/Docker/psql。需逐一驗證 migrations、SQL、Secrets、Vault/Cron、project scope、JWT 相容與錯誤恢復；禁止先寫入現有專案。
來源 https://supabase.com/docs/reference/api/introduction
https://supabase.com/changelog/33720-deploy-and-update-edge-functions-using-the-management-api
Meta：客戶自有 App，Standard/Advanced Access 依角色和權限判定；外部真實留言及 Webhook 仍需驗收，不承諾免審查。
來源 https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/data-handling-questions/faqs/
Windows：候選 PySide6，目錄式封裝 ZIP，Qt 官方 pyside6-deploy 或 PyInstaller 待驗證，商用散布授權、簽章、乾淨 Windows 11 x64 實測待完成。
來源 https://doc.qt.io/qtforpython-6/deployment/index.html
維護：健康檢查、重新授權、安全續裝、升級、備份還原、緊急停止、診斷與安全移除；不擴充七項社群功能。
下一步在獨立測試專案進行 API capability proof，與乾淨 Windows 封裝測試；不得改動目前運作系統。完整 changelog markdown 本次讀取失敗。
