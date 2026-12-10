# 已封存（2026-12-10）

`customer-v1/` 是買斷安裝版候選（engine / gui / installer），狀態 NO_GO，
不是月租雲端版的正式程式碼。

正式版是 `customer-app/`：雲端 7 支 Edge Function 的原始碼與模組結構
全部對應 customer-app/，Supabase 專案 sandwichdad-subscription-staging
運作的就是這一套。

本目錄保留供歷史參考，不要在此開發新功能，也不要把這裡的 schema
（social_* 表名）套用到雲端，雲端不存在這些表。
