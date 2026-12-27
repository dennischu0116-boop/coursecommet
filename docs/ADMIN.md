# 管理後台與權限模型

## 角色
| 角色 | 權限 |
| --- | --- |
| `super` 超級管理員 | 全部權限，含管理員帳號與角色管理、系統設定 |
| `content` 內容管理員 | 檢舉處理、文章隱藏／恢復／下架 |
| `data` 資料管理員 | 課程／老師合併、API 同步 |

## 實作方式
- 管理員文件：`admins/{uid}` = `{ role, active, email, createdAt }`，
  只能由 Firebase Console 或具 super 權限的 Cloud Function 建立（rules 禁止前端寫入）。
- `firestore.rules` 的 `isAdmin()` 檢查 admins 文件存在且 active。
- 所有管理操作應寫入 `auditLogs`（操作者、時間、對象、動作）。
- 後台頁面 `/admin` 目前為骨架：數據總覽 + 檢舉自動隱藏清單的恢復/下架。
  TODO：登入守衛（非管理員導向登入頁）、文章搜尋管理、課程/老師合併、
  API 同步觸發與紀錄、多管理員新增/停用/指派角色、門檻設定。

## 登入（學校信箱驗證）
- 只用 `@student.nsysu.edu.tw` email link，**絕不收集選課/SSO 密碼**。
- TODO：完成 email link 回跳登入、rules 收緊為已驗證學校信箱才能發文、
  文章所有權改以 uid 認定、裝置文章認領、一人一課一則改以帳號限制、
  按讚/收藏合併到帳號。
