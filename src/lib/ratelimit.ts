"use client";
/**
 * 前端節流（第一道防線）：同一裝置短時間內重複發文/檢舉先擋下。
 * 正式環境另有 Cloud Functions checkRateLimit 與 firestore.rules 檢查，
 * 前端節流不能取代伺服器端限制（見 docs/ARCHITECTURE.md）。
 */
const KEY = "hkt-rate-limit";
export const RATE_LIMITS = { post: 30_000, report: 10_000, like: 1_000 } as const;
export type RateAction = keyof typeof RATE_LIMITS;

export function checkClientRateLimit(action: RateAction): { ok: boolean; waitSec: number } {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
    const last = all[action] ?? 0;
    const wait = RATE_LIMITS[action] - (Date.now() - last);
    if (wait > 0) return { ok: false, waitSec: Math.ceil(wait / 1000) };
    all[action] = Date.now();
    localStorage.setItem(KEY, JSON.stringify(all));
    return { ok: true, waitSec: 0 };
  } catch { return { ok: true, waitSec: 0 }; }
}
