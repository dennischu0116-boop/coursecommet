"use client";
import { use } from "react";
import Link from "next/link";
import { useAppData, toggleFav } from "@/lib/store";
import { aggregate, fmt } from "@/lib/aggregate";
import { CourseCard, ScoreBadges } from "@/components/ui";

export default function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const teacher = decodeURIComponent(id);
  const data = useAppData();
  const courses = data.courses.filter((c) => c.teacher === teacher);
  const reviews = data.reviews.filter((r) => r.teacher === teacher);
  const a = aggregate(reviews); // 老師綜合分：所有評價推分直接平均

  if (data.loading) return <p className="muted">載入中…</p>;
  return (
    <div>
      <h1>{teacher}</h1>
      <div className="card row between">
        <div>
          <ScoreBadges a={a} />
          <div className="muted small" style={{ marginTop: 6 }}>共 {a.count} 則評價・{courses.length} 門課</div>
        </div>
        <div className="push-score">
          <div className="push-num">{fmt(a.push)}</div>
          <div className="muted small">老師綜合分（推）</div>
        </div>
      </div>
      <h2>開過的課程</h2>
      {courses.length === 0 && <p className="muted">目錄中找不到這位老師的課程。</p>}
      {courses.map((c) => (
        <CourseCard key={c.id} course={c}
          a={aggregate(data.reviews.filter((r) => r.courseId === c.id))}
          fav={data.favs.has(c.id)} onFav={() => { toggleFav(c.id); data.refresh(); }} />
      ))}
      <p><Link href="/rankings">看老師排行榜 →</Link></p>
    </div>
  );
}
