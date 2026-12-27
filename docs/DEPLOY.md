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
- App Hosting：建立 backend，連接 GitHub repo `dennischu0116-boop/coursecommet`，
  分支 `main`，根目錄 `.`。

## 3. 設定環境變數（App Hosting secrets）
在 App Hosting 後端設定下列 secrets（名稱需與 apphosting.yaml 一致）：
- NEXT_PUBLIC_FIREBASE_API_KEY
- NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
- NEXT_PUBLIC_FIREBASE_PROJECT_ID
- NEXT_PUBLIC_FIREBASE_APP_ID
- NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
- NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID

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
App Hosting 連接 GitHub 後，push 到 `main` 會自動建置部署。
部署前確認建置步驟有產生課程目錄（`npm run sync:catalog`），
或把產生的 `public/data/catalog.json` 納入部署流程（目前 .gitignore 排除產生檔）。

## 6. 上線檢查
- 首頁搜尋、進階搜尋、課程頁、老師頁、排行榜可正常開啟。
- 快速/完整評分可送出，平均與排行榜正確，檢舉 3 次自動隱藏。
- 示範評價有清楚標示；正式上線前移除或保留標示，避免誤認為真實評價。
- Firebase Console 設定預算警示；檢查 Firestore 用量。
- Authentication 的授權網域加入正式網域。

## 尚未完成（部署後下一階段）
- 登入 email link 回跳完成與帳號合併。
- 管理後台完整功能與多管理員管理介面。
- Cloud Functions 定時目錄同步發布流程。
- 前端改讀 aggregates/snapshots 快照、人機驗證與速率限制。
