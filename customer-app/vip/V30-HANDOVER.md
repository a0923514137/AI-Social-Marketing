# V30 營運交接與凍結紀錄

日期：2026-12-08

## 正式基準
- Pages: customer-app-v1 / 85249e6fe146367e401b2908e1dbfd1dc66e3450
- vip-arsenal V28 ACTIVE / 7c1b769181b23ca347384d47f7f191db3240050f
- arsenal-subscription V36 ACTIVE / 42c0a8b122a6a9ad3d81210ea234e97ebb3873cc
- Pages 與 PWA Actions 已查核 success。
- 管理員登入、永久 VIP、保命金操作由使用者回報 PASS；未獨立重現實帳測試。

## 維護規則
- 正式管理員以既有 F16_TEST_LINE_USER_ID 伺服器白名單判定；Session 仍有期限。
- 一般會員試用、收款、續約、到期及財務公式不變。
- 停止新增功能。
- Pages workflow 依賴 member.test.mjs、server/security.test.mjs、vip/ui.test.mjs；不得任意刪除。
- 舊 v12-4.html 由發布流程複製首頁，保留相容性。
- 77：未完成全量依賴盤點，不刪除檔案或分支。
- 99：保存交接基準；尚未建立完整可還原封存包，不宣稱清理或封存完成。
