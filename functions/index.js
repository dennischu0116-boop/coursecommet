/**
 * Cloud Functions（低額度設計）：
 * - onReviewWrite：評價寫入時同步更新課程/老師彙總（aggregates），讀取時不重算。
 * - onReportCreate：檢舉達 3 次自動隱藏評價，待管理員確認。
 * - rebuildSnapshots：定時重建首頁/排行榜/最新心得快照（snapshots/home），前端只讀一份。
 * - scheduledCatalogSync：每日同步課程 API 目錄（骨架，見 TODO）。
 */
const { onDocumentWritten, onDocumentCreated } = require("firebase-functions/v2/firestore");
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

exports.scheduledCatalogSync = onSchedule(
  { schedule: "0 10 * * *", timeZone: "Asia/Taipei" },
  async () => {
    // TODO: 抓課程 API current.json，產生 catalog 並上傳到 Hosting/CDN 靜態檔，
    // 或寫入 snapshots/catalogMeta。同步結果寫 apiSyncLogs；失敗保留舊目錄。
    // 本機/CI 目前可用 scripts/sync-catalog.mjs 產生 public/data/catalog.json。
    await db.collection("apiSyncLogs").add({
      startedAt: Date.now(), status: "todo",
      note: "scheduledCatalogSync 骨架，尚未接上目錄發布流程",
    });
  }
);
