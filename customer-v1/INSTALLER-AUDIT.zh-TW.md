# G3 安裝器審查
NO_GO
依據 7db94708 install.ps1 與 schedule.sql。
- 三處 regex 被插入 finally 區塊，須整檔重寫而非字串替換。
- 憑證收集與驗證在 SQL、Function 部署後，須移至寫入前。
- 初始化非冪等，須版本標記及結構核對，拒絕未知既有結構。
- 直接 DB host 限制須提供官方 pooler 相容方案及 TLS 驗證。
- 明文暫存 env 須限制權限、清理及異常處理；禁止輸出憑證。
- 排程須在驗收前停用。
- 交付前必須執行 PowerShell parser、SQL fresh install、Deno compile、續裝與失敗注入測試。
- 保留七項核定功能，原系統不修改。
本文件只記錄審查，不放行開發。
