"use client";
import Link from "next/link";
import { useAppData, deleteReview, toggleLike, reportReview } from "@/lib/store";
import { ReviewCard } from "@/components/ui";

export default function MyPage() {
  const data = useAppData();
  const mine = data.reviews.filter((r) => r.deviceId === data.device && !r.isDemo);
  return (
    <div>
      <h1>我的</h1>
      <p><Link href="/login" style={{ color: "#c2255c", fontWeight: 700 }}>學校信箱登入</Link>
        <span className="muted small">（登入上線前，文章以這台裝置認定）</span></p>
      <p><Link href="/favorites">我的收藏 →</Link>・<Link href="/rules">使用規則</Link></p>
      <h2>我的文章</h2>
      {mine.length === 0 && <p className="muted">這台裝置還沒有發表評價。</p>}
      {mine.map((r) => (
        <div key={r.id}>
          <p className="small muted" style={{ marginBottom: 4 }}>
            <Link href={`/courses/${encodeURIComponent(r.courseId)}`}><b>{r.courseName}</b>・{r.teacher}</Link>
            {r.status === "hidden" && <span className="demo-tag">已被檢舉自動隱藏，待管理員確認</span>}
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
