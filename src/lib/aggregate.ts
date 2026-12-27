import type { Aggregate, Review } from "./types";

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** 只計入 published；甜涼料只計有填的評價（快速評分不稀釋分項）。 */
export function aggregate(reviews: Review[]): Aggregate {
  const pub = reviews.filter((r) => r.status === "published");
  const pick = (k: "sweet" | "easy" | "content") =>
    avg(pub.map((r) => r[k]).filter((v): v is number => v != null));
  return {
    count: pub.length,
    push: avg(pub.map((r) => r.push)),
    sweet: pick("sweet"),
    easy: pick("easy"),
    content: pick("content"),
    likes: pub.reduce((a, r) => a + r.likes, 0),
    latestAt: pub.reduce((a, r) => Math.max(a, r.createdAt), 0),
  };
}

export const fmt = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(1));

/** 熱門分數：評價篇數、按讚、收藏與近期活動的簡單加權（權重可調）。 */
export function hotScore(a: Aggregate, favorites: number, now = Date.now()): number {
  const recency = a.latestAt ? Math.max(0, 1 - (now - a.latestAt) / (30 * 864e5)) : 0;
  return a.count * 3 + a.likes + favorites * 2 + recency * 5;
}
