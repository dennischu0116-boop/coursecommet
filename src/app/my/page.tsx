"use client";
import { useState } from "react";
import Link from "next/link";
import { useAppData, deleteReview, toggleLike, reportReview } from "@/lib/store";
import { useAuthState, signOutUser } from "@/lib/auth";
import { isMine, mergeDeviceDataToAccount } from "@/lib/account";
import { ReviewCard } from "@/components/ui";

export default function MyPage() {
  const data = useAppData();
  const auth = useAuthState();
  const [msg, setMsg] = useState("");
  const uid = auth.user?.uid ?? null;
  const mine = data.reviews.filter((r) => isMine(r, uid, data.device));
  const unclaimed = data.reviews.filter((r) => !r.isDemo && !r.ownerUid && r.deviceId === data.device).length;
  return (
    <div>
      <h1>我的</h1>
      {auth.user ? (
        <div className="card">
          <p>已登入：<b>{auth.user.email}</b></p>
          {unclaimed > 0 && (
            <p className="small">這台裝置有 {unclaimed} 則尚未認領的文章。
              <button className="text-btn" style={{ color: "#c2255c", fontWeight: 700 }} onClick={async () => {
                const merged = await mergeDeviceDataToAccount(auth.user!, data.reviews, data.device);
                setMsg(`已認領 ${merged.claimed} 則文章，按讚與收藏已合併到帳號。`);
                data.refresh();
              }}>認領並合併到帳號</button>
            </p>
          )}
          <button className="btn secondary" onClick={async () => { await signOutUser(); setMsg("已登出。"); }}>登出</button>
        </div>
      ) : (
        <p><Link href="/login" style={{ color: "#c2255c", fontWeight: 700 }}>學校信箱登入</Link>
          <span className="muted small">（未登入時文章以這台裝置認定，登入後可認領）</span></p>
      )}
      {msg && <p>{msg}</p>}
      <p><Link href="/favorites">我的收藏 →</Link>・<Link href="/rules">使用規則</Link></p>
      <h2>我的文章</h2>
      {mine.length === 0 && <p className="muted">還沒有發表評價。</p>}
      {mine.map((r) => (
        <div key={r.id}>
          <p className="small muted" style={{ marginBottom: 4 }}>
            <Link href={`/courses/${encodeURIComponent(r.courseId)}`}><b>{r.courseName}</b>・{r.teacher}</Link>
            {r.status === "hidden" && <span className="demo-tag">已被檢舉自動隱藏，待管理員確認</span>}
            {!r.ownerUid && auth.user && <span className="demo-tag">尚未認領</span>}
          </p>
          <ReviewCard r={r} liked={data.likes.has(r.id)} reported={data.reports.has(r.id)}
            onLike={async () => { await toggleLike(r, data.reviews, data.likes.has(r.id)); data.refresh(); }}
            onReport={async () => { await reportReview(r, data.reviews, "其他"); data.refresh(); }} />
          <p className="row gap">
            <Link className="btn secondary" href={`/post?edit=${r.id}`}>編輯</Link>
            <button className="btn secondary" onClick={async () => {
              if (confirm("確定刪除這則評價？")) { await deleteReview(r.id, data.reviews); data.refresh(); }
            }}>刪除</button>
          </p>
        </div>
      ))}
    </div>
  );
}
