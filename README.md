# 好課推推（coursecommet）

中山大學選課經驗分享網站：課程甜／涼／料／推評分、修課心得、老師綜合分與排行榜。
手機優先、簡潔底色加彩色評分標籤。

## 快速開始（本機示範模式）
未設定 Firebase 也能跑：自動使用範例目錄、標示清楚的示範評價與 localStorage。

```bash
npm install
npm run dev        # http://localhost:3000
```

## 載入真實課程目錄
課程資料來自非官方課程 API（靜態 JSON）：
https://github.com/dennischu0116-boop/nsysu-course-api

```bash
npm run sync:catalog   # 產生 public/data/catalog.json 與 snapshot.json（不進版控）
```

目錄由 CDN 提供、前端快取搜尋，減少 Firestore 讀取（見 docs/ARCHITECTURE.md）。

## 環境變數
複製 `.env.example` 為 `.env.local` 並填入 Firebase Web 設定。
未填時使用本機示範模式。不要把真實金鑰或 `.env.local` 提交到 repo。

## Firebase 部署
需要 Blaze 方案（App Hosting 與 Cloud Functions）並設定預算警示。

```bash
npm i -g firebase-tools
firebase login
firebase use <your-project-id>
firebase deploy --only firestore:rules,firestore:indexes,functions
# App Hosting：連接此 GitHub repo 後自動部署（apphosting.yaml）
```

部署前先執行 `npm run sync:catalog` 產生目錄，或在 CI 建置步驟加入。
完整步驟見 [docs/DEPLOY.md](docs/DEPLOY.md)。

## 功能
- 首頁搜尋、熱門課程、最新心得；進階搜尋（關鍵字、系所、必選修、學期、甜涼料推最低分、排序）
- 課程頁聚合評價（推分最醒目）、老師頁綜合分（所有評價推分直接平均）
- 課程與老師雙排行榜（至少 3 則評價才進榜）
- 快速評分（只填推）／完整評分（甜涼料平均帶入推、可手動調整，標示推分來源）
- 匿名或暱稱；心得等欄位全選填；直接上架；檢舉 3 次自動隱藏待管理員確認
- 按讚、收藏先存裝置；同一裝置一門課一則評價，可編輯/刪除自己的文章
- 底部導覽：首頁、排行榜、＋評分（正中間）、收藏、我的

## 尚未完成
- 學校信箱登入的回跳完成與帳號合併（介面與 TODO 已留，見 src/lib/auth.ts）
  —— 安全底線：絕不收集選課系統／SSO 密碼，只用 @student.nsysu.edu.tw 信箱驗證。
- 管理後台完整功能（目前骨架，權限模型見 docs/ADMIN.md）
- Cloud Functions 定時目錄同步發布流程（骨架，見 functions/index.js）
- 留言功能（未定案，不在第一版）

## 資料來源聲明
課程資料為非官方 API 整理的公開靜態 JSON，非國立中山大學官方資料；
實際開課、時間、教室與選課規定以學校選課系統為準。
