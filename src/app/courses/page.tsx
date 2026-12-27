"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppData, toggleFav } from "@/lib/store";
import { aggregate, hotScore } from "@/lib/aggregate";
import { CourseCard } from "@/components/ui";
import type { ScoreKey } from "@/lib/types";
import { SCORE_META } from "@/lib/types";

type SortKey = ScoreKey | "count" | "latest" | "hot";
const PAGE = 30;

function AdvancedSearch() {
  const params = useSearchParams();
  const data = useAppData();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [dept, setDept] = useState("");
  const [compulsory, setCompulsory] = useState("");
  const [semester, setSemester] = useState("");
  const [min, setMin] = useState<Record<ScoreKey, string>>({ sweet: "", easy: "", content: "", push: "" });
  const [sort, setSort] = useState<SortKey>("push");
  const [shown, setShown] = useState(PAGE);

  const depts = useMemo(() => [...new Set(data.courses.map((c) => c.dept))].sort(), [data.courses]);
  const semesters = useMemo(() => [...new Set(data.courses.flatMap((c) => c.semesters ?? (c.semester ? [c.semester] : [])))].sort().reverse(), [data.courses]);
  const byCourse = useMemo(() => {
    const m = new Map<string, ReturnType<typeof aggregate>>();
    for (const c of data.courses) m.set(c.id, aggregate(data.reviews.filter((r) => r.courseId === c.id)));
    return m;
  }, [data.courses, data.reviews]);

  const list = data.courses
    .filter((c) => !q.trim() || (c.nameZh + (c.nameEn ?? "") + c.teacher + c.dept).includes(q.trim()))
    .filter((c) => !dept || c.dept === dept)
    .filter((c) => compulsory === "" || c.compulsory === (compulsory === "true"))
    .filter((c) => !semester || (c.semesters ?? [c.semester]).includes(semester))
    .filter((c) => (Object.keys(min) as ScoreKey[]).every((k) => {
      if (!min[k]) return true;
      const v = byCourse.get(c.id)?.[k];
      return v != null && v >= Number(min[k]);
    }))
    .sort((a, b) => {
      const A = byCourse.get(a.id)!, B = byCourse.get(b.id)!;
      if (sort === "count") return B.count - A.count;
      if (sort === "latest") return B.latestAt - A.latestAt;
      if (sort === "hot") return hotScore(B, 0) - hotScore(A, 0);
      return (B[sort] ?? -1) - (A[sort] ?? -1) || B.count - A.count;
    });

  return (
    <div>
      <h1>{q.trim() ? "搜尋結果" : "進階搜尋"}</h1>
      <input placeholder="關鍵字：課名或老師" value={q} onChange={(e) => setQ(e.target.value)} />
      <details style={{ marginTop: 12 }}>
        <summary>篩選與排序</summary>
        <label>系所／開課單位</label>
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">全部</option>{depts.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <div className="grid2">
          <div><label>必修／選修</label>
            <select value={compulsory} onChange={(e) => setCompulsory(e.target.value)}>
              <option value="">全部</option><option value="true">必修</option><option value="false">選修</option>
            </select></div>
          <div><label>學期</label>
            <select value={semester} onChange={(e) => setSemester(e.target.value)}>
              <option value="">全部</option>{semesters.map((s) => <option key={s} value={s}>{s}</option>)}
            </select></div>
        </div>
        <div className="grid2">
          {(Object.keys(min) as ScoreKey[]).map((k) => (
            <div key={k}><label>{SCORE_META[k].label}分至少</label>
              <select value={min[k]} onChange={(e) => setMin({ ...min, [k]: e.target.value })}>
                <option value="">不限</option>{[3, 3.5, 4, 4.5].map((v) => <option key={v} value={v}>{v} 分以上</option>)}
              </select></div>
          ))}
        </div>
        <label>排序</label>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="push">推分高到低</option><option value="sweet">甜分</option>
          <option value="easy">涼分</option><option value="content">料分</option>
          <option value="count">評價篇數</option><option value="latest">最新評價</option><option value="hot">熱門</option>
        </select>
      </details>
      <p className="muted small">共 {list.length} 門課</p>
      {list.slice(0, shown).map((c) => (
        <CourseCard key={c.id} course={c} a={byCourse.get(c.id)!} fav={data.favs.has(c.id)}
          onFav={() => { toggleFav(c.id); data.refresh(); }} />
      ))}
      {shown < list.length && <button className="btn secondary" onClick={() => setShown(shown + PAGE)}>載入更多</button>}
    </div>
  );
}

export default function CoursesPage() {
  return <Suspense><AdvancedSearch /></Suspense>;
}
