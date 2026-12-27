"use client";
import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/store";
import { aggregate, fmt } from "@/lib/aggregate";
import { RANKING_MIN_REVIEWS } from "@/lib/types";

export default function Rankings() {
  const data = useAppData();
  const [tab, setTab] = useState<"courses" | "teachers">("courses");

  // 快照優先（靜態 snapshot.json / Firestore snapshots/home），無快照才即時計算
  const snapshotCourseRows = (data.snapshot?.courseRanking ?? [])
    .map((row) => ({ c: data.courses.find((c) => c.id === row.key), a: row }))
    .filter((x): x is { c: NonNullable<typeof x.c>; a: typeof x.a } => Boolean(x.c));
  const courseRows = snapshotCourseRows.length ? snapshotCourseRows : data.courses
    .map((c) => ({ c, a: aggregate(data.reviews.filter((r) => r.courseId === c.id)) }))
    .filter((x) => x.a.count >= RANKING_MIN_REVIEWS)
    .sort((x, y) => (y.a.push ?? 0) - (x.a.push ?? 0) || y.a.count - x.a.count || y.a.likes - x.a.likes);

  const snapshotTeacherRows = (data.snapshot?.teacherRanking ?? []).map((row) => ({ t: row.key, a: row }));
  const teacherNames = [...new Set(data.courses.map((c) => c.teacher))];
  const teacherRows = snapshotTeacherRows.length ? snapshotTeacherRows : teacherNames
    .map((t) => ({ t, a: aggregate(data.reviews.filter((r) => r.teacher === t)) }))
    .filter((x) => x.a.count >= RANKING_MIN_REVIEWS)
    .sort((x, y) => (y.a.push ?? 0) - (x.a.push ?? 0) || y.a.count - x.a.count || y.a.likes - x.a.likes);

  return (
    <div>
      <h1>排行榜</h1>
      <p className="muted small">至少 {RANKING_MIN_REVIEWS} 則評價才進榜，依推分排序。</p>
      <div className="tabs">
        <button className={tab === "courses" ? "tab active" : "tab"} onClick={() => setTab("courses")}>課程推分榜</button>
        <button className={tab === "teachers" ? "tab active" : "tab"} onClick={() => setTab("teachers")}>老師推分榜</button>
      </div>
      {tab === "courses" && courseRows.map(({ c, a }, i) => (
        <Link key={c.id} href={`/courses/${encodeURIComponent(c.id)}`} className="rank-row">
          <span><b>{i + 1}.</b> {c.nameZh}<span className="muted small">・{c.teacher}・{a.count} 則</span></span>
          <span className="push-num" style={{ fontSize: 22 }}>{fmt(a.push)}</span>
        </Link>
      ))}
      {tab === "teachers" && teacherRows.map(({ t, a }, i) => (
        <Link key={t} href={`/teachers/${encodeURIComponent(t)}`} className="rank-row">
          <span><b>{i + 1}.</b> {t}<span className="muted small">・{a.count} 則評價</span></span>
          <span className="push-num" style={{ fontSize: 22 }}>{fmt(a.push)}</span>
        </Link>
      ))}
      {((tab === "courses" && courseRows.length === 0) || (tab === "teachers" && teacherRows.length === 0)) && (
        <p className="muted">還沒有達到 {RANKING_MIN_REVIEWS} 則評價的項目。</p>
      )}
    </div>
  );
}
