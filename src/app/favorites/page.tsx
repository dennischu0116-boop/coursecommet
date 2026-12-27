"use client";
import { useAppData, toggleFav } from "@/lib/store";
import { aggregate } from "@/lib/aggregate";
import { CourseCard } from "@/components/ui";

export default function Favorites() {
  const data = useAppData();
  const list = data.courses.filter((c) => data.favs.has(c.id));
  return (
    <div>
      <h1>我的收藏</h1>
      <p className="muted small">收藏先存在這台裝置，登入上線後會合併到帳號。</p>
      {list.length === 0 && <p className="muted">還沒有收藏的課程，在課程卡片按 ☆ 即可收藏。</p>}
      {list.map((c) => (
        <CourseCard key={c.id} course={c} a={aggregate(data.reviews.filter((r) => r.courseId === c.id))}
          fav onFav={() => { toggleFav(c.id); data.refresh(); }} />
      ))}
    </div>
  );
}
