"use client";
import type { User } from "firebase/auth";
import type { AdminProfile, Review, UserProfile } from "./types";
import { getDb, firebaseEnabled } from "./firebase";

/**
 * 帳號合併與所有權邏輯。
 * - 未登入：文章以 deviceId 認定，一裝置一門課一則。
 * - 登入後：文章以 ownerUid 認定，一帳號一門課一則；
 *   裝置文章可認領（寫入 ownerUid），按讚/收藏合併到 users/{uid}。
 * 未設定 Firebase 時函式安全 no-op / 回傳本機結果，不報錯。
 */
const LS = { reviews: "hkt-reviews-v1", likes: "hkt-likes", favs: "hkt-favs" };
const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};

export function isMine(r: Review, uid: string | null, device: string): boolean {
  if (r.isDemo) return false;
  if (uid && r.ownerUid) return r.ownerUid === uid;
  return r.deviceId === device;
}

/** 一人一課一則：登入以 uid 優先，未登入（或舊文章未認領）以 deviceId。 */
export function findExistingReview(
  reviews: Review[], courseId: string, uid: string | null, device: string
): Review | undefined {
  return reviews.find((r) => r.courseId === courseId && isMine(r, uid, device));
}

export interface MergeResult { claimed: number; likes: number; favs: number; skipped: boolean }

/**
 * 登入後合併裝置資料到帳號：
 * 1. 本裝置未認領文章寫入 ownerUid（Firestore 批次更新；本機模式改 localStorage）。
 * 2. 按讚/收藏與 users/{uid} 既有清單取聯集寫回，並同步回 localStorage。
 * 若同一門課帳號已有另一則評價，裝置那則不認領（避免一人一課兩則），留待使用者自行刪除。
 */
export async function mergeDeviceDataToAccount(user: User, reviews: Review[], device: string): Promise<MergeResult> {
  const localLikes = read<string[]>(LS.likes, []);
  const localFavs = read<string[]>(LS.favs, []);
  const mineByCourse = new Map<string, Review>();
  for (const r of reviews) if (r.ownerUid === user.uid) mineByCourse.set(r.courseId, r);
  const claimable = reviews.filter(
    (r) => !r.isDemo && !r.ownerUid && r.deviceId === device && !mineByCourse.has(r.courseId)
  );

  if (!firebaseEnabled) {
    // 本機示範模式：只在本機標記 ownerUid，方便預覽合併後狀態
    const ids = new Set(claimable.map((r) => r.id));
    const next = reviews.map((r) => (ids.has(r.id) ? { ...r, ownerUid: user.uid } : r));
    localStorage.setItem(LS.reviews, JSON.stringify(next));
    return { claimed: claimable.length, likes: localLikes.length, favs: localFavs.length, skipped: false };
  }

  const { doc, getDoc, setDoc, writeBatch } = await import("firebase/firestore");
  const db = getDb()!;
  const userRef = doc(db, "users", user.uid);
  const existing = (await getDoc(userRef)).data() as Partial<UserProfile> | undefined;
  const likes = [...new Set([...(existing?.likes ?? []), ...localLikes])];
  const favs = [...new Set([...(existing?.favs ?? []), ...localFavs])];
  const claimedReviewIds = [...new Set([...(existing?.claimedReviewIds ?? []), ...claimable.map((r) => r.id)])];

  const batch = writeBatch(db);
  for (const r of claimable) batch.update(doc(db, "reviews", r.id), { ownerUid: user.uid, updatedAt: Date.now() });
  await batch.commit();
  const now = Date.now();
  await setDoc(userRef, {
    uid: user.uid, email: user.email ?? "", likes, favs, claimedReviewIds,
    createdAt: existing?.createdAt ?? now, updatedAt: now,
  } satisfies UserProfile);
  localStorage.setItem(LS.likes, JSON.stringify(likes));
  localStorage.setItem(LS.favs, JSON.stringify(favs));
  return { claimed: claimable.length, likes: likes.length, favs: favs.length, skipped: false };
}

/** 讀取 users/{uid}（按讚/收藏合併結果）。未設定 Firebase 回傳 null。 */
export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  if (!firebaseEnabled) return null;
  const { doc, getDoc } = await import("firebase/firestore");
  const snap = await getDoc(doc(getDb()!, "users", uid));
  return snap.exists() ? (snap.data() as UserProfile) : null;
}

/** 讀取 admins/{uid} 權限。未設定 Firebase 或非管理員回傳 null。 */
export async function loadAdminProfile(uid: string): Promise<AdminProfile | null> {
  if (!firebaseEnabled) return null;
  try {
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await getDoc(doc(getDb()!, "admins", uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Omit<AdminProfile, "uid">;
    return d.active ? { uid, ...d } : null;
  } catch { return null; }
}

export function adminCan(role: AdminProfile["role"] | null, area: "content" | "data" | "super"): boolean {
  if (!role) return false;
  if (role === "super") return true;
  return role === area;
}
