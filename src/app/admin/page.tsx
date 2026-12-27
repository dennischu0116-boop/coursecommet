"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppData, upsertReview } from "@/lib/store";
import { useAuthState } from "@/lib/auth";
import { loadAdminProfile, adminCan } from "@/lib/account";
import type { AdminProfile, ReviewStatus } from "@/lib/types";
import { firebaseEnabled } from "@/lib/firebase";
import ManualImport from "@/components/manual-import";

/**
 * 管理後台：數據總覽、檢舉處理、文章搜尋管理。
 * 權限：admins/{uid} 角色 super/content/data（見 docs/ADMIN.md）；
 * 正式環境未登入或非管理員不可操作，firestore.rules 同步驗證。
 * 本機示範模式（未設定 Firebase）僅供預覽介面，操作只影響本機資料。
 * 課程/老師合併、API 同步觸發、多管理員管理尚未串接，介面清楚標示 TODO。
 */
export default function AdminPage() {
  const data = useAppData();
  const auth = useAuthState();
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [adminLoading, setAdminLoading] = useState(firebaseEnabled);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "all">("all");

  useEffect(() => {
    (async () => {
      if (!firebaseEnabled || !auth.user) { setAdmin(null); setAdminLoading(false); return; }
      setAdmin(await loadAdminProfile(auth.user.uid));
      setAdminLoading(false);
    })();
  }, [auth.user]);

  const hidden = data.reviews.filter((r) => r.status === "hidden");
  const published = data.reviews.filter((r) => r.status === "published");
  const searched = useMemo(() => data.reviews.filter((r) =>
    (statusFilter === "all" || r.status === statusFilter) &&
    (!q.trim() || (r.courseName + r.teacher + (r.text ?? "") + (r.nickname ?? "")).includes(q.trim()))
  ).slice(0, 50), [data.reviews, q, statusFilter]);

  // 登入守衛：正式環境需管理員登入；示範模式開放預覽
  if (firebaseEnabled && (auth.loading || adminLoading)) return <p className="muted">確認管理員權限中…</p>;
  if (firebaseEnabled && !auth.user) {
    return (
      <div>
        <h1>管理後台</h1>
        <p className="muted">請先以管理員的學校信箱登入。</p>
        <Link className="btn" href="/login">前往登入</Link>
      </div>
    );
  }
  if (firebaseEnabled && !admin) {
    return (
      <div>
        <h1>管理後台</h1>
        <p className="muted">{auth.user?.email} 不是管理員（admins 文件不存在或已停用），無法進入後台。</p>
      </div>
    );
  }

  const role = admin?.role ?? null;
  const canContent = !firebaseEnabled || adminCan(role, "content");
  const canData = !firebaseEnabled || adminCan(role, "data");

  async function setStatus(r: (typeof data.reviews)[number], status: ReviewStatus) {
    await upsertReview({ ...r, status, reportCount: status === "published" ? 0 : r.reportCount, updatedAt: Date.now() }, data.reviews);
    data.refresh();
  }

  return (
    <div>
      <h1>管理後台</h1>
      {!firebaseEnabled && <p className="demo-tag">本機示範模式：正式環境需以管理員帳號登入（見 docs/ADMIN.md）</p>}
      {admin && <p className="small muted">管理員：{auth.user?.email}・角色 {admin.role}</p>}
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
            <button className="btn" disabled={!canContent} onClick={() => setStatus(r, "published")}>恢復上架</button>
            <button className="btn secondary" disabled={!canContent} onClick={() => setStatus(r, "removed")}>正式下架</button>
          </div>
          {!canContent && <p className="small muted">你的角色沒有內容管理權限。</p>}
        </div>
      ))}

      <h2>文章搜尋管理</h2>
      <input placeholder="搜尋課名、老師、心得或暱稱…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="tabs" style={{ marginTop: 10 }}>
        {([["all", "全部"], ["published", "上架中"], ["hidden", "已隱藏"], ["removed", "已下架"]] as const).map(([v, label]) => (
          <button key={v} className={statusFilter === v ? "tab active" : "tab"} onClick={() => setStatusFilter(v)}>{label}</button>
        ))}
      </div>
      {searched.length === 0 && <p className="muted">沒有符合的文章。</p>}
      {searched.map((r) => (
        <div key={r.id} className="card">
          <b>{r.courseName}</b><span className="muted">・{r.teacher}・推 {r.push.toFixed(1)}・{r.status}{r.isDemo ? "・示範" : ""}</span>
          <p className="small">{r.text || "（無心得文字）"}</p>
          <div className="row gap">
            {r.status !== "published" && <button className="btn secondary" disabled={!canContent} onClick={() => setStatus(r, "published")}>恢復</button>}
            {r.status === "published" && <button className="btn secondary" disabled={!canContent} onClick={() => setStatus(r, "hidden")}>隱藏</button>}
            {r.status !== "removed" && <button className="btn secondary" disabled={!canContent} onClick={() => setStatus(r, "removed")}>下架</button>}
          </div>
        </div>
      ))}

      <ManualImport courses={data.courses} canEdit={canContent} createdBy={auth.user?.uid ?? "demo"} />

      <h2>課程／老師合併與 API 同步（尚未串接）</h2>
      <div className="card">
        <p className="small muted">
          TODO：同名老師拆分/合併、重複課程合併需 Cloud Function 以批次更新 reviews.courseId/teacher 並重算彙總；
          API 同步目前由 GitHub Actions 每日跑 scripts/sync-catalog.mjs 並上傳 artifact，
          App Hosting 建置時產生目錄；同步紀錄將寫入 apiSyncLogs 後在此顯示。
          {canData ? "" : "（你的角色沒有資料管理權限）"}
        </p>
        <div className="row gap">
          <button className="btn secondary" disabled>合併課程（TODO）</button>
          <button className="btn secondary" disabled>手動同步 API（TODO）</button>
        </div>
      </div>

      <h2>多管理員管理（尚未串接）</h2>
      <p className="small muted">
        TODO：新增/停用管理員與指派角色（super/content/data）需 super 權限 Cloud Function 寫入 admins/{`{uid}`}，
        前端 rules 禁止直接寫入；目前請由 Firebase Console 建立 admins 文件。所有操作應寫入 auditLogs。
      </p>
    </div>
  );
}
