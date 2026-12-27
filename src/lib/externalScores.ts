"use client";
import type { ExternalScore, ExternalScoreStatus } from "./types";
import { getDb, firebaseEnabled } from "./firebase";
import { externalScoreKey } from "./manualImport";

/**
 * 外部參考分數資料層（管理員手動匯入）。
 * 只存課程對應、甜/涼/推、學期、來源連結與標籤、狀態；
 * 絕不存文章全文或作者身分。不計入站內平均與排行榜。
 * Firestore: externalScores 集合；未設定 Firebase 時用 localStorage 示範。
 */
const LS_KEY = "hkt-external-scores-v1";

function readLocal(): ExternalScore[] {
  try {
    const v = localStorage.getItem(LS_KEY);
    return v ? (JSON.parse(v) as ExternalScore[]) : [];
  } catch { return []; }
}
function writeLocal(list: ExternalScore[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

/** 後台清單：全部（含 hidden/pending），新到舊。 */
export async function loadExternalScores(): Promise<ExternalScore[]> {
  if (!firebaseEnabled) return readLocal().sort((a, b) => b.createdAt - a.createdAt);
  const { collection, getDocs, query, orderBy, limit } = await import("firebase/firestore");
  const snap = await getDocs(
    query(collection(getDb()!, "externalScores"), orderBy("createdAt", "desc"), limit(500))
  );
  return snap.docs.map((d) => ({ ...(d.data() as ExternalScore), id: d.id }));
}

/** 課程頁：只讀該課程 active 的外部參考分數。 */
export async function loadExternalScoresForCourse(courseId: string): Promise<ExternalScore[]> {
  if (!firebaseEnabled) {
    return readLocal().filter((s) => s.courseId === courseId && s.status === "active");
  }
  const { collection, getDocs, query, where } = await import("firebase/firestore");
  const snap = await getDocs(query(
    collection(getDb()!, "externalScores"),
    where("courseId", "==", courseId),
    where("status", "==", "active")
  ));
  return snap.docs.map((d) => ({ ...(d.data() as ExternalScore), id: d.id }));
}

export interface SaveExternalResult {
  saved: ExternalScore[];
  duplicates: ExternalScore[];
}

/**
 * 批次儲存匯入結果；同一來源連結+課程已存在時列為重複並跳過（不覆寫），
 * 由後台顯示警告，管理員可先刪除舊筆再重新匯入。
 */
export async function saveExternalScores(
  items: Omit<ExternalScore, "id" | "createdAt" | "updatedAt">[],
  existing: ExternalScore[]
): Promise<SaveExternalResult> {
  const seen = new Set(existing.map(externalScoreKey));
  const saved: ExternalScore[] = [];
  const duplicates: ExternalScore[] = [];
  const now = Date.now();
  for (const item of items) {
    const key = externalScoreKey(item);
    if (seen.has(key)) { duplicates.push({ ...item, id: "", createdAt: now, updatedAt: now }); continue; }
    seen.add(key);
    saved.push({ ...item, id: crypto.randomUUID(), createdAt: now, updatedAt: now });
  }
  if (saved.length === 0) return { saved, duplicates };

  if (!firebaseEnabled) {
    writeLocal([...saved, ...readLocal()]);
    return { saved, duplicates };
  }
  const { doc, writeBatch } = await import("firebase/firestore");
  const db = getDb()!;
  const batch = writeBatch(db);
  for (const s of saved) batch.set(doc(db, "externalScores", s.id), s);
  await batch.commit();
  return { saved, duplicates };
}

/** 隱藏/恢復/標記待對應（原作者要求移除時先隱藏，再決定刪除）。 */
export async function setExternalScoreStatus(
  id: string, status: ExternalScoreStatus, all: ExternalScore[]
): Promise<void> {
  if (!firebaseEnabled) {
    writeLocal(all.map((s) => (s.id === id ? { ...s, status, updatedAt: Date.now() } : s)));
    return;
  }
  const { doc, updateDoc } = await import("firebase/firestore");
  await updateDoc(doc(getDb()!, "externalScores", id), { status, updatedAt: Date.now() });
}

export async function deleteExternalScore(id: string, all: ExternalScore[]): Promise<void> {
  if (!firebaseEnabled) {
    writeLocal(all.filter((s) => s.id !== id));
    return;
  }
  const { doc, deleteDoc } = await import("firebase/firestore");
  await deleteDoc(doc(getDb()!, "externalScores", id));
}
