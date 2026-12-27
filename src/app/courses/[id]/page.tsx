"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useAppData, toggleFav, toggleLike, reportReview } from "@/lib/store";
import { aggregate, fmt } from "@/lib/aggregate";
import { ReviewCard, ScoreBadges } from "@/components/ui";
import type { ExternalScore } from "@/lib/types";
import { loadExternalScoresForCourse } from "@/lib/externalScores";
import { aggregateExternalScores } from "@/lib/manualImport";

const PAGE = 10;

export default function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = decodeURIComponent(id);
  const data = useAppData();
  const [shown, setShown] = useState(PAGE);
  const course = data.courses.find((c) => c.id === courseId);
  const reviews = data.reviews
    .filter((r) => r.courseId === courseId && r.status === "published")
    .sort((a, b) => b.createdAt - a.createdAt);
  const a = aggregate(reviews);
  const [external, setExternal] = useState<ExternalScore[]>([]);
  useEffect(() => {
    loadExternalScoresForCourse(courseId).then(setExternal).catch(() => setExternal([]));
  }, [courseId]);
  const ext = aggregateExternalScores(external);

  if (data.loading) return <p className="muted">載入中…</p>;
  if (!course) return <p>找不到這門課。<Link href="/courses">回進階搜尋</Link></p>;

  return (
    <div>
      <h1>{course.nameZh}</h1>
      <p className="muted">
        <Link href={`/teachers/${encodeURIComponent(course.teacher)}`} style={{ color: "#c2255c", fontWeight: 700 }}>{course.teacher}</Link>
        ・{course.dept}
      </p>
      <div className="card row between">
        <div>
          <ScoreBadges a={a} />
          <div className="muted small" style={{ marginTop: 6 }}>{a.count} 則評價</div>
        </div>
        <div className="push-score">
          <div className="push-num">{fmt(a.push)}</div>
          <div className="muted small">推</div>
          <button className="icon-btn" onClick={() => { toggleFav(course.id); data.refresh(); }} aria-label="收藏">
            {data.favs.has(course.id) ? "★" : "☆"}
          </button>
        </div>
      </div>
      <details>
        <summary>課程資訊</summary>
        <p className="small">
          課號 {course.courseNo}・{course.credit ?? "—"} 學分・{course.compulsory ? "必修" : "選修"}
          {course.semester && <>・學期 {course.semester}</>}
          {course.room && <>・教室 {course.room}</>}
          {course.english && <>・英語授課</>}
          {course.tags?.length ? <>・{course.tags.join("、")}</> : null}
          {course.remarks && <><br />備註：{course.remarks}</>}
        </p>
      </details>
      {ext.count > 0 && (
        <div className="card">
          <b>外部參考分數</b>
          <span className="muted small">（管理員手動匯入，{ext.count} 筆；不計入上方站內評價平均）</span>
          <p style={{ margin: "8px 0" }}>
            <span className="badges">
              <span className="badge">甜 {fmt(ext.sweet)}</span>
              <span className="badge">涼 {fmt(ext.cool)}</span>
              <span className="badge">推 {fmt(ext.push)}</span>
              <span className="badge">料 —</span>
            </span>
          </p>
          {ext.sources.map((src, i) => (
            <p key={i} className="small muted" style={{ margin: 0 }}>
              來源：{src.label}・
              <a href={src.url} target="_blank" rel="noreferrer" style={{ color: "#c2255c" }}>原文連結</a>
            </p>
          ))}
        </div>
      )}
      <p><Link className="btn" href={`/post?course=${encodeURIComponent(course.id)}`}>我也要評分</Link></p>
      <h2>評價與心得</h2>
      {reviews.length === 0 && <p className="muted">還沒有評價，來當第一個推的人。</p>}
      {reviews.slice(0, shown).map((r) => (
        <ReviewCard key={r.id} r={r} liked={data.likes.has(r.id)} reported={data.reports.has(r.id)}
          onLike={async () => { await toggleLike(r, data.reviews, data.likes.has(r.id)); data.refresh(); }}
          onReport={async () => {
            const reason = prompt("檢舉原因（人身攻擊／公布個資／不實或灌水／廣告／其他）", "其他");
            if (reason != null) { await reportReview(r, data.reviews, reason); data.refresh(); }
          }} />
      ))}
      {shown < reviews.length && <button className="btn secondary" onClick={() => setShown(shown + PAGE)}>載入更多評價</button>}
    </div>
  );
}
