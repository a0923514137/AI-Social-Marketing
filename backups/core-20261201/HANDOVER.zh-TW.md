# 社群自動化交接 2026-12-01

Staging: sandwichdad-social-staging。Production NO_GO。

## 線上基準
- social-webhook V59：FB/IG 即時回覆，458 行，本輪未修改。
- social-admin V59：Telegram 管理，553 行，移除舊審核。
- social-worker V63：Threads 每五分鐘掃描，保留海巡、YouTube、TikTok，1821 行，移除 FB/IG 預覽。
- 合計 2832 行，原 3581 行。

## 資料庫
保留 10 張 public 表，r53_keyword_rules、r54_reply_templates 封存於 social_archive。r54_reply_controls 因 claims 外鍵保留。

## 排程
Threads scan 每五分鐘啟用；YouTube 預覽停用；舊 IG 預覽排程清理。

## 驗收
瘦身前 FB/IG/Threads 真實發送及 Telegram 管理 PASS。瘦身後 Admin/Worker 原始碼部署一致，仍需執行期驗收。Threads 掃描最多 20 篇，partial=true，非完整歷史覆蓋。

## 待辦
Secrets 尚有舊引用，勿直接刪除。YouTube/TikTok 未正式啟用。正式主分支整合未完成。備份 JSON 為各版本完整原始碼快照。
