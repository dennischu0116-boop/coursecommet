# 架構說明（低 Firebase 額度）

## 原則
Firestore 免費額度有限（每日讀取約 5 萬次），因此：
- **課程目錄與搜尋索引**：`scripts/sync-catalog.mjs` 抓課程 API 產生
  `public/data/catalog.json`，由 Hosting CDN 提供、瀏覽器快取；
  搜尋、篩選、排序全部在前端做，幾乎不耗 Firestore 讀取。
- **首頁／排行榜／最新心得**：前端快照優先——先讀靜態 `public/data/snapshot.json`，
  再讀 Firestore `snapshots/home` 一份文件（Cloud Function `rebuildSnapshots` 每 30 分鐘重建），
  兩者皆無可用內容時才用 reviews 即時計算 fallback。
- **課程／老師平均**：`onReviewWrite` 在寫入評價時同步更新 `aggregates`，
  讀取時不重算全部評價。老師綜合分 = 所有評價推分直接平均。
- **評價列表**：分頁載入（一次 10 則），不用即時監聽（onSnapshot）。
- **按讚／收藏**：未登入狀態存裝置（localStorage）；登入後合併到 `users/{uid}`。
- **登入與所有權**：學校信箱 email link（只允許 @student.nsysu.edu.tw，絕不收集 SSO 密碼）；
  未登入文章以 deviceId 認定，登入後認領寫入 ownerUid，一帳號一門課一則。
- **防灌水**：Turnstile（未設定 site key 時跳過並標示；secret 只放 Functions secret）、
  前端節流（發文 30 秒/檢舉 10 秒）、Cloud Function `checkRateLimit` 時間窗限制、
  檢舉 3 次自動隱藏。
- **課程 API 同步**：每日一次（配合 API 約 09:00 更新），只抓靜態 JSON 並快取，
  不高頻率請求學校系統；同步失敗保留舊目錄。

代價：目錄分數與排行榜快照可能延遲數分鐘更新；課程頁評價即時。

## 資料模型（Firestore）
| 集合 | 說明 |
| --- | --- |
| `reviews/{id}` | 一則評價（甜涼料可為 null＝快速評分；pushSource 標示系統平均/作者自填；status: published/hidden/removed） |
| `reports/{id}` | 檢舉紀錄；達 3 次由 Function 自動隱藏評價 |
| `aggregates/course:{courseId}`、`aggregates/teacher:{name}` | 寫入時同步的彙總，唯讀給前端 |
| `snapshots/home` | 首頁熱門、雙排行榜、最新心得快照 |
| `users/{uid}` | 使用者按讚/收藏/認領文章清單（本人可讀寫） |
| `admins/{uid}` | 管理員角色（super/content/data）與 active |
| `rateLimits/{action}:{identity}` | 伺服器速率限制計數（Function 專用） |
| `auditLogs`、`apiSyncLogs` | 後台操作與同步紀錄 |

課程聚合鍵：`dept + courseNo + teacher`（base64url 編碼為 courseId），跨學期聚合。
老師只有姓名、同名先以姓名聚合，後台保留合併/拆分維護。

## 未設定 Firebase 時
網站自動使用本機示範模式：範例目錄 + 標示清楚的示範評價 + localStorage，
可完整試搜尋、評分、按讚收藏、檢舉隱藏、編輯刪除流程。

## 目錄同步發布
- GitHub Actions `.github/workflows/catalog-sync.yml`：手動 + 每日台灣 09:10 跑
  `sync:catalog`、typecheck、build，目錄上傳 artifact，不自動 commit 產生檔回 repo。
- App Hosting 建置以 `npm run build:catalog` 先產生目錄再 build
  （apphosting.yaml `scripts.buildCommand`，連結 Firebase 時需驗證格式）。
- Cloud Function `scheduledCatalogSync` 每日驗證 API 並記錄 `snapshots/catalogMeta`/`apiSyncLogs`。
- Repo 之後轉移到新 GitHub 帳號，workflow 隨 repo 轉移；課程 API repo 留在原帳號不動。
