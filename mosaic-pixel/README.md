# 馬賽克小人

純靜態網站（無需建置）。部署：推到 GitHub → Settings → Pages → Deploy from branch → main / root。
本機測試請用伺服器（ES module 不能用 file://）：`python -m http.server`

- 資料：存於瀏覽器 IndexedDB；「匯出備份」產生 JSON，可自行放進 GitHub repo 或雲端備份。
- 安全：嚴格 CSP（只允許自身腳本/樣式，無外部相依）、不使用 innerHTML、匯入資料嚴格驗證、防 iframe 嵌入。
- 模組：security / storage / gif / main，各司其職。
- 圖層（最多 8 層，每個影格共用同一組圖層）、自訂畫布 1–64 × 1–64、縮放（按鈕或 Ctrl+滾輪）、格線開關與無格線預覽。
- `js/effects.js`：由目前影格自動產生彈跳、搖擺、抖動、捲動、閃爍、彩虹變色等動畫。
