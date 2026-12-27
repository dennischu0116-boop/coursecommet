/**
 * Cloud Functions（低額度設計）：
 * - onReviewWrite：評價寫入時同步更新課程/老師彙總（aggregates），讀取時不重算。
 * - onReportCreate：檢舉達 3 次自動隱藏評價，待管理員確認。
 * - rebuildSnapshots：定時重建首頁/排行榜/最新心得快照（snapshots/home），前端只讀一份。
 * - scheduledCatalogSync：每日同步課程 API 目錄（骨架，見 TODO）。
 */
const { onDocumentWritten, onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();
const REPORT_HIDE_THRESHOLD = 3;
const RANKING_MIN_REVIEWS = 3;

function aggregate(reviews) {
  const pub = reviews.filter((r) => r.status === "published");
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const pick = (k) => avg(pub.map((r) => r[k]).filter((v) => v != null));
  return {
    count: pub.length,
    push: avg(pub.map((r) => r.push)),
    sweet: pick("sweet"), easy: pick("easy"), content: pick("content"),
    likes: pub.reduce((a, r) => a + (r.likes || 0), 0),
    latestAt: pub.reduce((a, r) => Math.max(a, r.createdAt || 0), 0),
    updatedAt: Date.now(),
  };
}

async function refreshAggregate(kind, key, field) {
  const snap = await db.collection("reviews").where(field, "==", key).get();
  const reviews = snap.docs.map((d) => d.data());
  await db.collection("aggregates").doc(`${kind}:${key}`).set({
    kind, key, ...aggregate(reviews),
    courseName: reviews[0]?.courseName ?? null,
    teacher: reviews[0]?.teacher ?? null,
  });
}

exports.onReviewWrite = onDocumentWritten("reviews/{id}", async (event) => {
  const before = event.data.before?.data();
  const after = event.data.after?.data();
  const targets = new Map();
  for (const r of [before, after]) {
    if (!r) continue;
    targets.set(`course:${r.courseId}`, ["course", r.courseId, "courseId"]);
    targets.set(`teacher:${r.teacher}`, ["teacher", r.teacher, "teacher"]);
  }
  for (const [kind, key, field] of targets.values()) await refreshAggregate(kind, key, field);
});

exports.onReportCreate = onDocumentCreated("reports/{id}", async (event) => {
  const { reviewId } = event.data.data();
  const ref = db.collection("reviews").doc(reviewId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const count = (snap.data().reportCount || 0) + 1;
    tx.update(ref, {
      reportCount: count,
      ...(count >= REPORT_HIDE_THRESHOLD && snap.data().status === "published"
        ? { status: "hidden" } : {}),
    });
  });
});

exports.rebuildSnapshots = onSchedule("every 30 minutes", async () => {
  const aggSnap = await db.collection("aggregates").get();
  const aggs = aggSnap.docs.map((d) => d.data());
  const byPush = (a, b) => (b.push ?? 0) - (a.push ?? 0) || b.count - a.count;
  const latestSnap = await db.collection("reviews")
    .where("status", "==", "published").orderBy("createdAt", "desc").limit(10).get();
  await db.collection("snapshots").doc("home").set({
    updatedAt: Date.now(),
    hotCourses: aggs.filter((a) => a.kind === "course" && a.count > 0).sort(byPush).slice(0, 10),
    courseRanking: aggs.filter((a) => a.kind === "course" && a.count >= RANKING_MIN_REVIEWS).sort(byPush).slice(0, 50),
    teacherRanking: aggs.filter((a) => a.kind === "teacher" && a.count >= RANKING_MIN_REVIEWS).sort(byPush).slice(0, 50),
    latestReviews: latestSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
});

const COURSE_API_URL =
  process.env.COURSE_API_URL ||
  "https://raw.githubusercontent.com/dennischu0116-boop/nsysu-course-api/master/data/current.json";

exports.scheduledCatalogSync = onSchedule(
  { schedule: "0 10 * * *", timeZone: "Asia/Taipei" },
  async () => {
    // 每日抓課程 API 驗證可用性並記錄目錄版本到 snapshots/catalogMeta 與 apiSyncLogs。
    // 靜態 catalog.json 本體由 GitHub Actions / App Hosting 建置時以
    // scripts/sync-catalog.mjs 產生（產生檔不進版控）；失敗保留舊目錄、不覆寫。
    const startedAt = Date.now();
    try {
      const res = await fetch(COURSE_API_URL);
      if (!res.ok) throw new Error(`API 回應 ${res.status}`);
      const raw = await res.json();
      const rows = Array.isArray(raw) ? raw : raw.courses ?? raw.data ?? [];
      if (!rows.length) throw new Error("API 資料為空，保留舊目錄");
      const meta = {
        updatedAt: Date.now(), source: COURSE_API_URL, rowCount: rows.length,
        teacherCount: new Set(rows.map((r) => (r.teacher ?? "").trim())).size,
      };
      await db.collection("snapshots").doc("catalogMeta").set(meta);
      await db.collection("apiSyncLogs").add({ startedAt, finishedAt: Date.now(), status: "ok", ...meta });
    } catch (e) {
      await db.collection("apiSyncLogs").add({
        startedAt, finishedAt: Date.now(), status: "error", note: String(e?.message ?? e),
      });
    }
  }
);

/**
 * 人機驗證：前端 Turnstile token 送到這裡以 secret 驗證。
 * TURNSTILE_SECRET_KEY 用 Firebase secret 設定（firebase functions:secrets:set），
 * 絕不寫進 repo。未設定 secret 時回傳 skipped，方便連結 Firebase 前先部署骨架；
 * 正式上線前必須設定並改為未通過即拒絕發文/檢舉。
 */
const turnstileSecret = defineSecret("TURNSTILE_SECRET_KEY");
exports.verifyTurnstile = onCall({ secrets: [turnstileSecret] }, async (request) => {
  const secret = turnstileSecret.value();
  const token = request.data?.token;
  if (!secret) return { ok: true, skipped: true, note: "TURNSTILE_SECRET_KEY 未設定" };
  if (!token) throw new HttpsError("invalid-argument", "缺少人機驗證 token");
  const body = new URLSearchParams({ secret, response: token });
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body,
  });
  const data = await res.json();
  return { ok: Boolean(data.success), skipped: false };
});

/**
 * 伺服器端速率限制骨架：以 uid（登入）或 deviceId 為鍵，
 * 在 rateLimits/{key} 用 transaction 檢查時間窗內次數。
 * 發文/檢舉流程連結 Firebase 後應先呼叫此函式，未通過回傳 resource-exhausted。
 */
const RATE_WINDOWS = { post: { windowMs: 60_000, max: 3 }, report: { windowMs: 60_000, max: 10 } };
exports.checkRateLimit = onCall(async (request) => {
  const action = request.data?.action;
  const rule = RATE_WINDOWS[action];
  if (!rule) throw new HttpsError("invalid-argument", "未知 action");
  const identity = request.auth?.uid ?? request.data?.deviceId;
  if (!identity) throw new HttpsError("invalid-argument", "缺少 uid/deviceId");
  const ref = db.collection("rateLimits").doc(`${action}:${identity}`);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const hits = (snap.exists ? snap.data().hits ?? [] : []).filter((t) => now - t < rule.windowMs);
    if (hits.length >= rule.max) {
      throw new HttpsError("resource-exhausted", "操作太頻繁，請稍後再試");
    }
    hits.push(now);
    tx.set(ref, { action, identity, hits, updatedAt: now });
    return { ok: true, remaining: rule.max - hits.length };
  });
});
