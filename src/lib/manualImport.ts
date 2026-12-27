import type { Course, ExternalScore } from "./types";

/**
 * 管理後台「手動匯入外部分數」解析器。
 * 管理員手動貼上文章文字，系統只截取課程對應與甜/涼/推分數；
 * 不保存文章全文、不保存作者暱稱/卡稱、不複製心得內容。
 * 外部參考分數與站內評價分開，不計入站內平均與排行榜；「料」留空。
 * 本模組為純函式（無瀏覽器/Firebase 相依），可直接以 node 測試。
 */

export interface ImportCandidate {
  courseName: string;
  teacher: string;
  sweet: number | null;
  cool: number | null;
  push: number | null;
  /** 0–1，依分數完整度與課名是否辨識估計 */
  confidence: number;
  warnings: string[];
  /** 解析依據的標題行（僅供後台預覽修正，不寫入資料庫） */
  headerHint: string;
}

export interface CourseMatch {
  course: Course;
  score: number; // 0–1
  reason: string;
}

type ScoreField = "sweet" | "cool" | "push";

const LABELS: { field: ScoreField; pattern: string }[] = [
  { field: "sweet", pattern: "甜度|甜" },
  { field: "cool", pattern: "涼度|輕鬆度|涼" },
  { field: "push", pattern: "推薦度|推薦指數|推薦|總評|整體|推" },
];

/** 全形數字/標點轉半形，方便解析。 */
export function normalizeText(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/／/g, "/")
    .replace(/：/g, ":")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/【/g, "[")
    .replace(/】/g, "]")
    .replace(/\r\n?/g, "\n");
}

interface ScoreHit {
  field: ScoreField;
  value: number;
  start: number;
  end: number;
}

function clampScore(v: number): number | null {
  if (!Number.isFinite(v) || v <= 0 || v > 5) return null;
  return Math.round(v * 10) / 10;
}

/** 找出所有「標籤 + 分數」：支援 5/5、4.5 分、4.5顆星、★★★★☆、★★★★.5 等寫法。 */
function findScoreHits(text: string): ScoreHit[] {
  const hits: ScoreHit[] = [];
  for (const { field, pattern } of LABELS) {
    // 數字型：甜度 5/5、涼:4.5、推薦度5分、推 4.5顆星
    const numRe = new RegExp(
      `(?:${pattern})\\s*[:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:/\\s*5|分|顆星|星)?`,
      "g"
    );
    for (const m of text.matchAll(numRe)) {
      const value = clampScore(parseFloat(m[1]));
      if (value == null) continue;
      hits.push({ field, value, start: m.index, end: m.index + m[0].length });
    }
    // 星號型：甜度 ★★★★★、涼 ★★★★☆、推薦 ★★★★.5
    const starRe = new RegExp(`(?:${pattern})\\s*[:：]?\\s*([★☆]{1,5}(?:\\.5)?)`, "g");
    for (const m of text.matchAll(starRe)) {
      const filled = (m[1].match(/★/g) ?? []).length;
      const value = clampScore(filled + (m[1].includes(".5") ? 0.5 : 0));
      if (value == null) continue;
      hits.push({ field, value, start: m.index, end: m.index + m[0].length });
    }
  }
  // 同位置重複（例如「甜度」同時被「甜」命中）只留最長者
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const deduped: ScoreHit[] = [];
  for (const h of hits) {
    const prev = deduped[deduped.length - 1];
    if (prev && h.start < prev.end && h.field === prev.field) continue;
    deduped.push(h);
  }
  return deduped;
}

/** 把相鄰的分數命中聚成一組（一門課的分數通常寫在一起）。 */
function clusterHits(hits: ScoreHit[]): ScoreHit[][] {
  const clusters: ScoreHit[][] = [];
  for (const h of hits) {
    const last = clusters[clusters.length - 1];
    const lastEnd = last ? Math.max(...last.map((x) => x.end)) : -Infinity;
    // 與上一組距離近、且該欄位尚未出現 → 同一門課；欄位重複出現視為下一門課
    if (last && h.start - lastEnd <= 60 && !last.some((x) => x.field === h.field)) {
      last.push(h);
    } else {
      clusters.push([h]);
    }
  }
  return clusters;
}

const NOISE_RE =
  /^(心得|分享|修課心得|選課心得|課程心得|上課方式|評分方式|給分|出席|作業|報告|考試|點名|適合|標籤|總結|結論|補充|注意|推薦給|課程內容|內容|方式|其他|ps|p\.s)/i;

function cleanHeaderLine(line: string): string {
  return line
    .replace(/^[\s#>*\-•·\d]+[.、)）:：]?\s*/, "")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/#\S+/g, " ")
    .replace(/\b\d{3}[-/][12]\b/g, " ") // 學期如 114-2
    .replace(/\s+/g, " ")
    .trim();
}

/** 從分數組之前的文字猜課名與老師；猜不準時留空並警告，交管理員修正，不亂配。 */
function guessCourseTeacher(
  segment: string
): { courseName: string; teacher: string; headerHint: string } {
  const labeledCourse = segment.match(/(?:課程名稱|課程|課名)\s*[:：]\s*([^\n,，;；]+?)(?=\s*(?:授課老師|授課教師|老師|教師|教授)\s*[:：]|\n|$)/);
  const labeledTeacher = segment.match(/(?:授課老師|授課教師|老師|教師|教授)\s*[:：]\s*([^\n,，;；]+)/);
  if (labeledCourse || labeledTeacher) {
    return {
      courseName: cleanHeaderLine(labeledCourse?.[1] ?? ""),
      teacher: cleanHeaderLine(labeledTeacher?.[1] ?? "").replace(/(老師|教授)$/, "").trim(),
      headerHint: [labeledCourse?.[0], labeledTeacher?.[0]].filter(Boolean).join(" "),
    };
  }

  const lines = segment
    .split("\n")
    .map(cleanHeaderLine)
    .filter((l) => l.length >= 2 && l.length <= 40 && !NOISE_RE.test(l));
  const header = lines[lines.length - 1] ?? "";
  if (!header) return { courseName: "", teacher: "", headerHint: "" };

  // 「傅安德老師的醫學學術英文表達」
  let m = header.match(/^(.{2,5}?)(?:老師|教授)的(.+)$/);
  if (m) return { teacher: m[1].trim(), courseName: m[2].trim(), headerHint: header };
  // 「醫學學術英文表達(傅安德)」「醫學學術英文表達 - 傅安德」「醫學學術英文表達/傅安德」
  m = header.match(/^(.+?)\s*(?:\((.{2,6})\)|[-/—]\s*(.{2,6}))$/);
  if (m) return { courseName: m[1].trim(), teacher: (m[2] ?? m[3]).trim(), headerHint: header };
  // 「傅安德 醫學學術英文表達」：首詞 2–4 個中文字視為老師名
  m = header.match(/^([\u4e00-\u9fff]{2,4})\s+(.+)$/);
  if (m && m[2].length >= 3) return { teacher: m[1], courseName: m[2].trim(), headerHint: header };
  // 只有課名
  return { courseName: header, teacher: "", headerHint: header };
}

/**
 * 解析貼上文字，輸出候選清單（一篇多課會拆成多筆）。
 * 只回傳課名/老師/分數，不回傳心得內容；headerHint 僅供預覽修正、不入庫。
 */
export function parseManualImport(raw: string): ImportCandidate[] {
  const text = normalizeText(raw ?? "");
  if (!text.trim()) return [];
  const clusters = clusterHits(findScoreHits(text));

  if (clusters.length === 0) {
    const guess = guessCourseTeacher(text);
    const looksLikeCourse = /(?:課程名稱|課程|課名)\s*[:：]/.test(text)
      || (guess.headerHint.length <= 24 && !/[。，！？]/.test(guess.headerHint));
    if (!guess.courseName || !looksLikeCourse) return [];
    return [{
      ...guess, sweet: null, cool: null, push: null,
      confidence: 0.2, warnings: ["未辨識到任何分數，請手動填寫或確認格式"],
    }];
  }

  const candidates: ImportCandidate[] = [];
  let prevEnd = 0;
  for (const cluster of clusters) {
    const start = Math.min(...cluster.map((h) => h.start));
    const end = Math.max(...cluster.map((h) => h.end));
    const segment = text.slice(prevEnd, start);
    prevEnd = end;
    const guess = guessCourseTeacher(segment);
    const scores: Record<ScoreField, number | null> = { sweet: null, cool: null, push: null };
    for (const h of cluster) scores[h.field] = h.value;

    // 「課名 老師」寫法被猜反時修正：課名含「老師」而老師欄沒有 → 互換
    if (/老師|教授/.test(guess.courseName) && guess.teacher && !/老師|教授/.test(guess.teacher)) {
      const t = guess.teacher;
      guess.teacher = guess.courseName.replace(/(老師|教授)$/, "").trim();
      guess.courseName = t;
    }
    const warnings: string[] = [];
    if (!guess.courseName) warnings.push("課名不明，請手動填寫並選擇對應課程");
    if (!guess.teacher) warnings.push("未辨識到老師，請確認");
    const missing = (["sweet", "cool", "push"] as ScoreField[])
      .filter((f) => scores[f] == null)
      .map((f) => ({ sweet: "甜", cool: "涼", push: "推" }[f]));
    if (missing.length) warnings.push(`缺${missing.join("、")}分數`);

    const filled = 3 - missing.length;
    const confidence = Math.min(
      1,
      filled * 0.25 + (guess.courseName ? 0.2 : 0) + (guess.teacher ? 0.05 : 0)
    );
    candidates.push({ ...guess, ...scores, confidence, warnings });
  }
  return candidates;
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}

function similarity(a: string, b: string): number {
  const x = normKey(a), y = normKey(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  const setX = new Set(x), setY = new Set(y);
  const inter = [...setX].filter((c) => setY.has(c)).length;
  return inter / Math.max(setX.size, setY.size);
}

/** 依課名+老師在目錄中找候選課程；分數不夠高時不自動配對，避免亂配。 */
export function matchCourses(
  candidate: Pick<ImportCandidate, "courseName" | "teacher">,
  courses: Course[],
  limit = 5
): CourseMatch[] {
  const scored = courses.map((course) => {
    const nameScore = Math.max(
      similarity(candidate.courseName, course.nameZh),
      course.nameEn ? similarity(candidate.courseName, course.nameEn) : 0
    );
    const teacherScore = candidate.teacher ? similarity(candidate.teacher, course.teacher) : 0;
    // 課名與老師互換寫法（「課名 老師」被猜反）時也能配到
    const swapped = Math.max(
      similarity(candidate.teacher, course.nameZh) * 0.9,
      similarity(candidate.courseName, course.teacher) * 0.5
    );
    const score = Math.max(nameScore * 0.75 + teacherScore * 0.25, swapped);
    const reason =
      nameScore >= 0.99 && teacherScore >= 0.99 ? "課名與老師完全符合"
      : nameScore >= 0.85 ? "課名高度相符"
      : teacherScore >= 0.99 ? "老師符合、課名部分相符"
      : "部分相符，請人工確認";
    return { course, score, reason };
  });
  return scored
    .filter((m) => m.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** 只有高分且明顯領先時才自動選定，否則交管理員選擇。 */
export function autoMatch(matches: CourseMatch[]): Course | null {
  const [top, second] = matches;
  if (!top || top.score < 0.8) return null;
  if (second && top.score - second.score < 0.08 && second.course.id !== top.course.id) return null;
  return top.course;
}

/** 去重鍵：同一來源連結 + 同一課程只匯入一次。 */
export function externalScoreKey(
  s: Pick<ExternalScore, "courseId" | "courseName" | "teacher" | "sourceUrl">
): string {
  const coursePart = s.courseId ?? `${normKey(s.courseName)}|${normKey(s.teacher)}`;
  return `${(s.sourceUrl ?? "").trim().toLowerCase()}::${coursePart}`;
}

export function aggregateExternalScores(list: ExternalScore[]) {
  const active = list.filter((s) => s.status === "active");
  const avg = (pick: (s: ExternalScore) => number | null) => {
    const xs = active.map(pick).filter((v): v is number => v != null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  return {
    count: active.length,
    sweet: avg((s) => s.sweet),
    cool: avg((s) => s.cool),
    push: avg((s) => s.push),
    sources: active
      .filter((s) => s.sourceUrl)
      .map((s) => ({ url: s.sourceUrl as string, label: s.sourceLabel })),
  };
}
