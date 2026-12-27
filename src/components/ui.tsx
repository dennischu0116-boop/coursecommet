"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Aggregate, Course, Review } from "@/lib/types";
import { SCORE_META } from "@/lib/types";
import { fmt } from "@/lib/aggregate";

export function BottomNav() {
  const path = usePathname();
  const item = (href: string, label: string) => (
    <Link href={href} className={path === href ? "nav-item active" : "nav-item"}>{label}</Link>
  );
  return (
    <nav className="bottom-nav">
      {item("/", "首頁")}
      {item("/rankings", "排行榜")}
      <Link href="/post" className="nav-post" aria-label="評分">＋評分</Link>
      {item("/favorites", "收藏")}
      {item("/my", "我的")}
    </nav>
  );
}

export function ScoreBadges({ a }: { a: Aggregate }) {
  return (
    <span className="badges">
      {(["sweet", "easy", "content"] as const).map((k) => (
        <span key={k} className="badge" style={{ color: SCORE_META[k].color, borderColor: SCORE_META[k].color }}>
          {SCORE_META[k].label} {fmt(a[k])}
        </span>
      ))}
    </span>
  );
}

export function CourseCard({ course, a, fav, onFav }: { course: Course; a: Aggregate; fav: boolean; onFav: () => void }) {
  return (
    <div className="card course-card">
      <Link href={`/courses/${encodeURIComponent(course.id)}`} className="course-main">
        <div className="course-name">{course.nameZh}</div>
        <div className="muted">{course.teacher}・{course.dept}</div>
        <ScoreBadges a={a} />
        <span className="muted small">{a.count} 則評價</span>
      </Link>
      <div className="push-score">
        <div className="push-num">{fmt(a.push)}</div>
        <div className="muted small">推</div>
        <button className="icon-btn" onClick={onFav} aria-label="收藏">{fav ? "★" : "☆"}</button>
      </div>
    </div>
  );
}

const CHECK_LABELS: [keyof Review["checks"], string][] = [
  ["homework", "作業"], ["report", "報告"], ["exam", "考試"], ["attendance", "點名"], ["group", "小組"],
];

export function ReviewCard({ r, liked, reported, onLike, onReport }: {
  r: Review; liked: boolean; reported: boolean; onLike: () => void; onReport: () => void;
}) {
  return (
    <article className="card">
      <div className="row between">
        <strong>{r.identity === "nickname" && r.nickname ? r.nickname : "匿名"}</strong>
        <span className="muted small">{new Date(r.createdAt).toLocaleDateString("zh-TW")}</span>
      </div>
      {r.isDemo && <div className="demo-tag">示範評價（非真實評價）</div>}
      <div className="row wrap gap">
        <span className="badge big" style={{ color: SCORE_META.push.color, borderColor: SCORE_META.push.color }}>
          推 {r.push.toFixed(1)}
        </span>
        {(["sweet", "easy", "content"] as const).map((k) =>
          r[k] != null ? (
            <span key={k} className="badge" style={{ color: SCORE_META[k].color, borderColor: SCORE_META[k].color }}>
              {SCORE_META[k].label} {r[k]!.toFixed(1)}
            </span>
          ) : null
        )}
        <span className="muted small">推分來源：{r.pushSource === "system" ? "系統平均" : "作者自填"}</span>
      </div>
      {r.text && <p>{r.text}</p>}
      {r.teaching && <p className="small"><b>上課方式：</b>{r.teaching}</p>}
      {r.grading && <p className="small"><b>評分方式：</b>{r.grading}</p>}
      {r.suitableFor && <p className="small"><b>適合誰：</b>{r.suitableFor}</p>}
      <div className="row wrap gap">
        {CHECK_LABELS.filter(([k]) => r.checks[k]).map(([, label]) => (
          <span key={label} className="chip">有{label}</span>
        ))}
        {r.tags.map((t) => <span key={t} className="chip">#{t}</span>)}
      </div>
      <div className="row gap">
        <button className="text-btn" onClick={onLike}>{liked ? "♥" : "♡"} {r.likes}</button>
        <button className="text-btn muted" onClick={onReport} disabled={reported}>{reported ? "已檢舉" : "檢舉"}</button>
      </div>
    </article>
  );
}
