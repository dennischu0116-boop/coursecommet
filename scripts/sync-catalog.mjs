#!/usr/bin/env node
/**
 * 課程目錄同步：抓非官方課程 API 靜態 JSON，轉成網站目錄格式，
 * 寫入 public/data/catalog.json（由 CDN 提供、前端快取搜尋，不耗 Firestore 讀取）
 * 與 public/data/snapshot.json（目錄版本資訊）。
 * 用法：npm run sync:catalog [-- --url <api-url>]
 * 聚合單位：dept + courseNo + teacher（跨學期合併，semesters 記錄出現學期）。
 */
import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const urlArg = process.argv.indexOf("--url");
const API_URL =
  (urlArg >= 0 && process.argv[urlArg + 1]) ||
  process.env.COURSE_API_URL ||
  "https://raw.githubusercontent.com/dennischu0116-boop/nsysu-course-api/master/data/current.json";

const slug = (s) => Buffer.from(s, "utf8").toString("base64url");

async function main() {
  console.log(`Fetching ${API_URL}`);
  const res = await fetch(API_URL);
  if (!res.ok) throw new Error(`API 回應 ${res.status}`);
  const raw = await res.json();
  const rows = Array.isArray(raw) ? raw : raw.courses ?? raw.data ?? [];
  if (!rows.length) throw new Error("API 資料為空，保留舊目錄不覆寫");

  const byKey = new Map();
  for (const r of rows) {
    const teacher = (r.teacher ?? "").trim();
    const id = slug(`${r.dept}|${r.courseNo}|${teacher}`);
    const prev = byKey.get(id);
    const semesters = new Set([...(prev?.semesters ?? []), r.semester].filter(Boolean));
    byKey.set(id, {
      id,
      dept: r.dept ?? "",
      courseNo: r.courseNo ?? "",
      nameZh: r.nameZh ?? "",
      nameEn: r.nameEn ?? undefined,
      teacher,
      credit: r.credit ?? null,
      compulsory: r.compulsory ?? null,
      semester: r.semester,
      semesters: [...semesters].sort(),
      grade: r.grade ?? null,
      classType: r.classType ?? null,
      room: r.room ?? null,
      schedule: r.schedule ?? null,
      english: r.english ?? null,
      tags: r.tags ?? [],
      remarks: r.remarks ?? null,
      capacity: r.capacity ?? null,
      enrolled: r.enrolled ?? null,
      remaining: r.remaining ?? null,
    });
  }

  const courses = [...byKey.values()].sort((a, b) => a.nameZh.localeCompare(b.nameZh, "zh-Hant"));
  const outDir = dirname(fileURLToPath(import.meta.url)) + "/../public/data";
  await mkdir(outDir, { recursive: true });
  const generatedAt = new Date().toISOString();
  await writeFile(`${outDir}/catalog.json`, JSON.stringify({ generatedAt, source: API_URL, courses }));
  // snapshot.json：目錄版本資訊 + 首頁/排行榜快照欄位（彙總由 Cloud Function
  // rebuildSnapshots 寫入 Firestore snapshots/home；靜態檔先給空陣列，
  // 前端讀不到可用快照時自動 fallback 即時計算）。
  await writeFile(
    `${outDir}/snapshot.json`,
    JSON.stringify({
      generatedAt, courseCount: courses.length,
      teacherCount: new Set(courses.map((c) => c.teacher)).size, source: API_URL,
      hotCourses: [], courseRanking: [], teacherRanking: [], latestReviews: [],
    }, null, 2)
  );
  console.log(`Done: ${courses.length} courses -> public/data/catalog.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
