# C02 隔離環境實測
專案 social-customer-v1-test / fquoesyljvgoctyrhdyw。原社群專案未修改；股票專案依授權暫停。
初始化候選 SQL 成功：9 tables、9 RLS、5 functions、reply/notification false。三支候選 Function V1 ACTIVE；admin/webhook JWT false、worker true。空規則及停用認領 PASS。
pg_cron、pg_net、vault 擴充成功。使用模擬 anon 值與資料庫生成測試 scheduler key，建立兩筆 Vault 與一支五分鐘 cron，同交易停用。重跑兩次均 2 vault / 1 job / inactive。未實際執行 cron HTTP。測試 SQL 與原 schedule.sql 不同，未修改原候選檔。
阻礙：現有 Supabase connector 無 Edge Secrets 設定操作，尚未測試直接 Management API、實際 JWT、scheduler secret 同步、完整 schema 續裝、Windows EXE、真實社群功能。Worker 舊 patrol/discovery 仍待移除。NO_GO。
