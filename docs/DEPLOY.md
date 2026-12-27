# Firebase 設定與部署（好課推推）

目標架構：Next.js 部署在 Firebase App Hosting，Firestore 存評價/彙總/快照，
Cloud Functions 做彙總、檢舉自動隱藏與快照重建，課程目錄走靜態 JSON 降低讀取額度。

## 1. 建立 Firebase 專案（專案擁有者本人操作）
1. 開 https://console.firebase.google.com ，用 Google 帳號登入。
2. 建立專案，名稱建議 `coursecommet`（或 `hao-ke-tui-tui`），記下 Project ID。
3. 升級為 Blaze 方案（App Hosting 與 Cloud Functions 需要），連結計費帳戶，
   並在 Google Cloud Billing 設定預算警示（建議先設小額，例如每月 NT$100 提醒）。
4. 在專案設定中新增 Web 應用程式，取得 Web 設定值：
   apiKey、authDomain、projectId、storageBucket、messagingSenderId、appId。
   這些是公開的 Web 設定，不是私鑰；權限控制靠 firestore.rules。

## 2. 啟用服務
- Firestore Database：建立資料庫，地區建議 asia-east1（台灣）。
- Authentication：啟用 Email/Password 並開啟 Email link（passwordless）登入。
  登入只允許 @student.nsysu.edu.tw；絕不收集選課系統/SSO 密碼。
- App Hosting：建立 backend，連接 GitHub repo，分支 `main`，根目錄 `.`。
  注意：`coursecommet` 之後會轉移到新的 GitHub 帳號，連結 App Hosting 時請用
  新帳號的 repo（轉移完成後再連結，避免之後還要重連）；課程 API repo 留在原帳號不動。

## 3. 設定環境變數（App Hosting secrets）
在 App Hosting 後端設定下列 secrets（名稱需與 apphosting.yaml 一致）：
- NEXT_PUBLIC_FIREBASE_API_KEY
- NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
- NEXT_PUBLIC_FIREBASE_PROJECT_ID
- NEXT_PUBLIC_FIREBASE_APP_ID
- NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
- NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
- NEXT_PUBLIC_TURNSTILE_SITE_KEY（人機驗證，未設定時前端跳過並標示）

不要把真實值寫進 repo；本機開發用 `.env.local`（已 gitignore）。

## 4. 部署 Firestore 規則、索引與 Cloud Functions
```bash
npm i -g firebase-tools
firebase login
firebase use <your-project-id>
npm run sync:catalog
firebase deploy --only firestore:rules,firestore:indexes,functions
```

## 5. 部署網站
App Hosting 連接 GitHub（新帳號 repo）後，push 到 `main` 會自動建置部署。
建置指令已設為 `npm run build:catalog`（先 `sync:catalog` 產生目錄再 build，
產生檔不進版控）；apphosting.yaml 的 `scripts.buildCommand` 格式需在連結
Firebase 時驗證，若平台不支援，改在 Console 設定 build command。
GitHub Actions 每日同步檢查只上傳 artifact，不自動 commit 產生檔。
Turnstile secret 用 `firebase functions:secrets:set TURNSTILE_SECRET_KEY` 設定，
絕不寫進 repo；未設定時 verifyTurnstile 回傳 skipped，正式上線前必須設定。

## 6. 上線檢查
- 首頁搜尋、進階搜尋、課程頁、老師頁、排行榜可正常開啟。
- 快速/完整評分可送出，平均與排行榜正確，檢舉 3 次自動隱藏。
- 示範評價有清楚標示；正式上線前移除或保留標示，避免誤認為真實評價。
- Firebase Console 設定預算警示；檢查 Firestore 用量。
- Authentication 的授權網域加入正式網域。

## 連結 Firebase 後需驗證
- 登入 email link 寄送/回跳/跨裝置確認、裝置文章認領與按讚收藏合併。
- Firestore rules/indexes 部署、admins/{uid} 建立與後台守衛。
- snapshots/home 重建與前端快照讀取、scheduledCatalogSync 紀錄。
- Turnstile site key/secret 驗證、checkRateLimit 串接發文/檢舉流程。
- App Hosting buildCommand 實際建置與目錄產生。
- 尚未串接：課程/老師合併、API 同步觸發、多管理員管理介面（TODO 已標示）。
