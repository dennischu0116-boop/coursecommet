"use client";
import { useAppData, upsertReview } from "@/lib/store";
import { firebaseEnabled } from "@/lib/firebase";

/**
 * 管理後台骨架：數據總覽與檢舉處理。
 * 正式權限模型見 docs/ADMIN.md：admins/{uid} 角色（super/content/data），
 * firestore.rules 以 custom claims / admins 文件驗證；未登入或非管理員不可操作。
 * 本機示範模式僅供預覽介面，操作只影響本機資料。
 */
export default function AdminPage() {
  const data = useAppData();
  const hidden = data.reviews.filter((r) => r.status === "hidden");
  const published = data.reviews.filter((r) => r.status === "published");
  return (
    <div>
      <h1>管理後台</h1>
      {!firebaseEnabled && <p className="demo-tag">本機示範模式：正式環境需以管理員帳號登入（見 docs/ADMIN.md）</p>}
      <div className="grid2">
        <div className="card"><b>{published.length}</b><div className="muted small">上架中評價</div></div>
        <div className="card"><b>{hidden.length}</b><div className="muted small">待處理（自動隱藏）</div></div>
        <div className="card"><b>{data.courses.length}</b><div className="muted small">目錄課程</div></div>
        <div className="card"><b>{new Set(data.courses.map((c) => c.teacher)).size}</b><div className="muted small">老師</div></div>
      </div>
      <h2>檢舉處理（自動隱藏待確認）</h2>
      {hidden.length === 0 && <p className="muted">目前沒有待處理文章。</p>}
      {hidden.map((r) => (
        <div key={r.id} className="card">
          <b>{r.courseName}</b><span className="muted">・{r.teacher}・被檢舉 {r.reportCount} 次</span>
          <p>{r.text || "（無心得文字）"}</p>
          <div className="row gap">
            <button className="btn" onClick={async () => { await upsertReview({ ...r, status: "published", reportCount: 0 }, data.reviews); data.refresh(); }}>恢復上架</button>
            <button className="btn secondary" onClick={async () => { await upsertReview({ ...r, status: "removed" }, data.reviews); data.refresh(); }}>正式下架</button>
          </div>
        </div>
      ))}
      <h2>其他功能（骨架）</h2>
      <ul className="small">
        <li>文章管理：搜尋、隱藏、恢復、刪除評價（TODO）</li>
        <li>課程／老師合併：同名老師與重複課程維護（TODO）</li>
        <li>API 同步：手動觸發與同步紀錄（scripts/sync-catalog.mjs、functions scheduledSync）</li>
        <li>多管理員權限：新增／停用管理員、指派角色（docs/ADMIN.md）</li>
        <li>系統設定：排行榜門檻、檢舉隱藏門檻（TODO）</li>
      </ul>
    </div>
  );
}
