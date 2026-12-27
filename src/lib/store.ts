"use client";
import { useCallback, useEffect, useState } from "react";
import type { Course, HomeSnapshot, Review } from "./types";
import { SAMPLE_COURSES, SAMPLE_REVIEWS } from "./seed";
import { getDb, firebaseEnabled } from "./firebase";
import { REPORT_HIDE_THRESHOLD } from "./types";
import { checkClientRateLimit } from "./ratelimit";

const LS = { reviews: "hkt-reviews-v1", device: "hkt-device", likes: "hkt-likes", favs: "hkt-favs", reports: "hkt-reports" };
const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

export function deviceId(): string {
  let id = localStorage.getItem(LS.device);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(LS.device, id); }
  return id;
}

export interface AppData {
  courses: Course[];
  reviews: Review[];
  likes: Set<string>;
  favs: Set<string>;
  reports: Set<string>;
  device: string;
  loading: boolean;
  catalogSource: "api" | "sample";
  /** 首頁/排行榜快照（優先靜態 snapshot.json，其次 Firestore snapshots/home）；null 表示改用即時計算 fallback。 */
  snapshot: HomeSnapshot | null;
  snapshotSource: "static" | "firestore" | "computed";
  refresh: () => void;
}

export function useAppData(): AppData {
  const [courses, setCourses] = useState<Course[]>(SAMPLE_COURSES);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [likes, setLikes] = useState<Set<string>>(new Set());
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [reports, setReports] = useState<Set<string>>(new Set());
  const [device, setDevice] = useState("");
  const [loading, setLoading] = useState(true);
  const [catalogSource, setCatalogSource] = useState<"api" | "sample">("sample");
  const [snapshot, setSnapshot] = useState<HomeSnapshot | null>(null);
  const [snapshotSource, setSnapshotSource] = useState<"static" | "firestore" | "computed">("computed");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      setDevice(deviceId());
      setLikes(new Set(read<string[]>(LS.likes, [])));
      setFavs(new Set(read<string[]>(LS.favs, [])));
      setReports(new Set(read<string[]>(LS.reports, [])));
      // 課程目錄：靜態 JSON（CDN 快取），不耗 Firestore 讀取
      try {
        const res = await fetch("/data/catalog.json", { cache: "force-cache" });
        if (res.ok) {
          const data = (await res.json()) as { courses?: Course[] };
          if (data.courses?.length) { setCourses(data.courses); setCatalogSource("api"); }
        }
      } catch { /* 使用範例目錄 */ }
      // 快照優先：先讀靜態 snapshot.json（CDN），再讀 Firestore snapshots/home 一份文件；
      // 兩者皆無或內容為空時 snapshot=null，頁面改用 reviews 即時計算 fallback。
      const usable = (v: Partial<HomeSnapshot> | null | undefined): v is HomeSnapshot =>
        Boolean(v && ((v.hotCourses?.length ?? 0) > 0 || (v.courseRanking?.length ?? 0) > 0 ||
          (v.teacherRanking?.length ?? 0) > 0 || (v.latestReviews?.length ?? 0) > 0));
      try {
        const res = await fetch("/data/snapshot.json", { cache: "force-cache" });
        if (res.ok) {
          const data = (await res.json()) as Partial<HomeSnapshot>;
          if (usable(data)) {
            setSnapshot({
              ...data,
              hotCourses: data.hotCourses ?? [], courseRanking: data.courseRanking ?? [],
              teacherRanking: data.teacherRanking ?? [], latestReviews: data.latestReviews ?? [],
            });
            setSnapshotSource("static");
          }
        }
      } catch { /* 無靜態快照，繼續嘗試 Firestore */ }
      if (firebaseEnabled) {
        const { collection, doc, getDoc, getDocs, query, orderBy, limit } = await import("firebase/firestore");
        try {
          const snapDoc = await getDoc(doc(getDb()!, "snapshots", "home"));
          const data = snapDoc.exists() ? (snapDoc.data() as Partial<HomeSnapshot>) : null;
          if (usable(data)) {
            setSnapshot({
              ...data,
              hotCourses: data.hotCourses ?? [], courseRanking: data.courseRanking ?? [],
              teacherRanking: data.teacherRanking ?? [], latestReviews: data.latestReviews ?? [],
            });
            setSnapshotSource("firestore");
          }
        } catch { /* 快照讀取失敗，使用 fallback 計算 */ }
        const db = getDb()!;
        const snap = await getDocs(query(collection(db, "reviews"), orderBy("createdAt", "desc"), limit(500)));
        setReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
      } else {
        setReviews(read<Review[]>(LS.reviews, SAMPLE_REVIEWS));
      }
      setLoading(false);
    })();
  }, [tick]);

  return { courses, reviews, likes, favs, reports, device, loading, catalogSource, snapshot, snapshotSource, refresh: useCallback(() => setTick((t) => t + 1), []) };
}

function saveLocalReviews(reviews: Review[]) { write(LS.reviews, reviews); }

export async function upsertReview(review: Review, all: Review[]): Promise<void> {
  if (firebaseEnabled) {
    const { doc, setDoc } = await import("firebase/firestore");
    await setDoc(doc(getDb()!, "reviews", review.id), review);
    return;
  }
  const next = all.some((r) => r.id === review.id)
    ? all.map((r) => (r.id === review.id ? review : r))
    : [review, ...all];
  saveLocalReviews(next);
}

export async function deleteReview(id: string, all: Review[]): Promise<void> {
  if (firebaseEnabled) {
    const { doc, deleteDoc } = await import("firebase/firestore");
    await deleteDoc(doc(getDb()!, "reviews", id));
    return;
  }
  saveLocalReviews(all.filter((r) => r.id !== id));
}

export async function toggleLike(review: Review, all: Review[], liked: boolean): Promise<void> {
  const likes = new Set(read<string[]>(LS.likes, []));
  if (liked) likes.delete(review.id); else likes.add(review.id);
  write(LS.likes, [...likes]);
  const delta = liked ? -1 : 1;
  if (firebaseEnabled) {
    const { doc, updateDoc, increment } = await import("firebase/firestore");
    await updateDoc(doc(getDb()!, "reviews", review.id), { likes: increment(delta) });
    return;
  }
  saveLocalReviews(all.map((r) => (r.id === review.id ? { ...r, likes: Math.max(0, r.likes + delta) } : r)));
}

export function toggleFav(courseId: string): void {
  const favs = new Set(read<string[]>(LS.favs, []));
  if (favs.has(courseId)) favs.delete(courseId); else favs.add(courseId);
  write(LS.favs, [...favs]);
}

/** 檢舉：同裝置一次；達門檻自動隱藏（正式環境由 Cloud Function 做同樣判斷）。 */
export async function reportReview(review: Review, all: Review[], reason: string): Promise<void> {
  if (!checkClientRateLimit("report").ok) return; // 前端節流，伺服器端另有速率限制
  const reports = new Set(read<string[]>(LS.reports, []));
  if (reports.has(review.id)) return;
  reports.add(review.id);
  write(LS.reports, [...reports]);
  if (firebaseEnabled) {
    const { collection, addDoc, doc, updateDoc, increment } = await import("firebase/firestore");
    const db = getDb()!;
    await addDoc(collection(db, "reports"), { reviewId: review.id, reason, deviceId: deviceId(), createdAt: Date.now(), status: "pending" });
    await updateDoc(doc(db, "reviews", review.id), { reportCount: increment(1) });
    return;
  }
  saveLocalReviews(all.map((r) => {
    if (r.id !== review.id) return r;
    const reportCount = r.reportCount + 1;
    return { ...r, reportCount, status: reportCount >= REPORT_HIDE_THRESHOLD ? ("hidden" as const) : r.status };
  }));
}
