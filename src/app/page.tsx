"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData, toggleFav, toggleLike, reportReview } from "@/lib/store";
import { aggregate, hotScore } from "@/lib/aggregate";
import { CourseCard, ReviewCard } from "@/components/ui";

export default function Home() {
  const data = useAppData();
  const [q, setQ] = useState("");
  const byCourse = useMemo(() => {
    const m = new Map<string, ReturnType<typeof aggregate>>();
    for (const c of data.courses) m.set(c.id, aggregate(data.reviews.filter((r) => r.courseId === c.id)));
    return m;
  }, [data.courses, data.reviews]);

  const results = q.trim()
    ? data.courses.filter((c) => (c.nameZh + c.teacher + c.dept).includes(q.trim())).slice(0, 20)
    : [];
  // 快照優先（靜態 snapshot.json / Firestore snapshots/home），無快照才即時計算
  const snapshotHot = (data.snapshot?.hotCourses ?? [])
    .map((row) => ({ course: data.courses.find((c) => c.id === row.key), a: row }))
    .filter((x): x is { course: NonNullable<typeof x.course>; a: typeof x.a } => Boolean(x.course))
    .slice(0, 3);
  const hot = snapshotHot.length
    ? snapshotHot.map((x) => x.course)
    : [...data.courses]
        .filter((c) => (byCourse.get(c.id)?.count ?? 0) > 0)
        .sort((a, b) => hotScore(byCourse.get(b.id)!, data.favs.has(b.id) ? 1 : 0) - hotScore(byCourse.get(a.id)!, data.favs.has(a.id) ? 1 : 0))
        .slice(0, 3);
  const hotAgg = (id: string) => snapshotHot.find((x) => x.course.id === id)?.a ?? byCourse.get(id)!;
  const latest = data.snapshot?.latestReviews?.length
    ? data.snapshot.latestReviews.filter((r) => r.status === "published").slice(0, 3)
    : data.reviews
        .filter((r) => r.status === "published")
        .sort((a, b) => Number(Boolean(b.text)) - Number(Boolean(a.text)) || b.createdAt - a.createdAt)
        .slice(0, 3);

  return (
    <div>
      <h1>選課前，先看學長姐怎麼推</h1>
      <input placeholder="搜尋課名或老師…" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="small"><Link href="/courses" style={{ color: "#c2255c", fontWeight: 700 }}>進階搜尋 →</Link>
        <span className="muted"> 依系所、必選修、分數篩選排序</span></p>
      {data.catalogSource === "sample" && !data.loading && (
        <p className="demo-tag">目前為範例目錄與示範評價；執行 npm run sync:catalog 可載入真實課程目錄</p>
      )}
      {q.trim() && (
        <>
          <h2>搜尋結果</h2>
          {results.length === 0 && <p className="muted">找不到符合的課程。</p>}
          {results.map((c) => (
            <CourseCard key={c.id} course={c} a={byCourse.get(c.id)!} fav={data.favs.has(c.id)}
              onFav={() => { toggleFav(c.id); data.refresh(); }} />
          ))}
        </>
      )}
      <h2>熱門課程</h2>
      {hot.map((c) => (
        <CourseCard key={c.id} course={c} a={hotAgg(c.id)} fav={data.favs.has(c.id)}
          onFav={() => { toggleFav(c.id); data.refresh(); }} />
      ))}
      <h2>最新心得</h2>
      {latest.map((r) => (
        <div key={r.id}>
          <p className="small muted" style={{ marginBottom: 4 }}>
            <Link href={`/courses/${encodeURIComponent(r.courseId)}`}><b>{r.courseName}</b>・{r.teacher}</Link>
          </p>
          <ReviewCard r={r} liked={data.likes.has(r.id)} reported={data.reports.has(r.id)}
            onLike={async () => { await toggleLike(r, data.reviews, data.likes.has(r.id)); data.refresh(); }}
            onReport={async () => { await reportReview(r, data.reviews, "其他"); data.refresh(); }} />
        </div>
      ))}
      <p><Link href="/rankings" style={{ color: "#c2255c", fontWeight: 700 }}>看課程與老師排行榜 →</Link></p>
    </div>
  );
}
