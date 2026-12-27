import type { Course, Review } from "./types";

/**
 * 範例目錄與示範評價：只在尚未同步真實課程目錄（public/data/catalog.json）
 * 或未設定 Firebase 時使用，讓本機可直接示範流程。
 * 示範評價一律 isDemo=true，介面會標示「示範」，不是真實評價。
 */
export const SAMPLE_COURSES: Course[] = [
  { id: "sample-1", dept: "外國語文學系", courseNo: "SAMPLE01", nameZh: "醫學學術英文表達", teacher: "傅安德", credit: 2, compulsory: false, semester: "1142", english: true, tags: ["ESP"], remarks: "範例課程" },
  { id: "sample-2", dept: "資訊工程學系", courseNo: "SAMPLE02", nameZh: "資料結構", teacher: "範例老師甲", credit: 3, compulsory: true, semester: "1151" },
  { id: "sample-3", dept: "企業管理學系", courseNo: "SAMPLE03", nameZh: "行銷管理", teacher: "範例老師乙", credit: 3, compulsory: false, semester: "1151" },
  { id: "sample-4", dept: "通識教育中心", courseNo: "SAMPLE04", nameZh: "電影與社會", teacher: "範例老師丙", credit: 2, compulsory: false, semester: "1151" },
  { id: "sample-5", dept: "資訊工程學系", courseNo: "SAMPLE05", nameZh: "作業系統", teacher: "範例老師甲", credit: 3, compulsory: true, semester: "1151" },
  { id: "sample-6", dept: "海洋科學系", courseNo: "SAMPLE06", nameZh: "海洋生態學導論", teacher: "範例老師丁", credit: 2, compulsory: false, semester: "1151" },
];

const base = {
  identity: "anonymous" as const, tags: [] as string[],
  checks: { homework: false, report: false, exam: false, attendance: false, group: false },
  status: "published" as const, likes: 0, reportCount: 0, deviceId: "demo", isDemo: true,
};
const day = 864e5;
const now = Date.now();

function demo(partial: Partial<Review> & Pick<Review, "id" | "courseId" | "courseName" | "teacher" | "dept" | "push">): Review {
  return {
    mode: "full", sweet: null, easy: null, content: null, pushSource: "author",
    createdAt: now - day, updatedAt: now - day, ...base, ...partial,
  } as Review;
}

export const SAMPLE_REVIEWS: Review[] = [
  demo({ id: "demo-1", courseId: "sample-1", courseName: "醫學學術英文表達", teacher: "傅安德", dept: "外國語文學系", sweet: 5, easy: 4.5, content: 5, push: 4.8, pushSource: "system", text: "【示範評價】上課以學術英文表達練習為主，期中期末有報告，給分友善。", tags: ["跨院選修", "ESP"], checks: { homework: true, report: true, exam: false, attendance: true, group: true }, likes: 12, createdAt: now - 2 * day }),
  demo({ id: "demo-2", courseId: "sample-1", courseName: "醫學學術英文表達", teacher: "傅安德", dept: "外國語文學系", sweet: 4.5, easy: 4, content: 4.5, push: 4.3, pushSource: "system", text: "【示範評價】適合想練英文簡報的人。", likes: 5, createdAt: now - 5 * day }),
  demo({ id: "demo-3", courseId: "sample-1", courseName: "醫學學術英文表達", teacher: "傅安德", dept: "外國語文學系", mode: "quick", push: 5, text: "【示範評價】推！", likes: 3, createdAt: now - 1 * day }),
  demo({ id: "demo-4", courseId: "sample-2", courseName: "資料結構", teacher: "範例老師甲", dept: "資訊工程學系", sweet: 3.5, easy: 2.5, content: 5, push: 3.7, pushSource: "system", text: "【示範評價】作業多但學到很多。", checks: { homework: true, report: false, exam: true, attendance: false, group: false }, likes: 8, createdAt: now - 3 * day }),
  demo({ id: "demo-5", courseId: "sample-2", courseName: "資料結構", teacher: "範例老師甲", dept: "資訊工程學系", sweet: 4, easy: 3, content: 4.5, push: 3.8, pushSource: "system", likes: 2, createdAt: now - 6 * day }),
  demo({ id: "demo-6", courseId: "sample-2", courseName: "資料結構", teacher: "範例老師甲", dept: "資訊工程學系", mode: "quick", push: 4, likes: 1, createdAt: now - 4 * day }),
  demo({ id: "demo-7", courseId: "sample-4", courseName: "電影與社會", teacher: "範例老師丙", dept: "通識教育中心", sweet: 5, easy: 5, content: 3.5, push: 4.5, pushSource: "system", text: "【示範評價】涼課，看電影寫心得。", likes: 15, createdAt: now - 2 * day }),
  demo({ id: "demo-8", courseId: "sample-4", courseName: "電影與社會", teacher: "範例老師丙", dept: "通識教育中心", sweet: 4.5, easy: 5, content: 4, push: 4.5, pushSource: "system", likes: 6, createdAt: now - 7 * day }),
  demo({ id: "demo-9", courseId: "sample-4", courseName: "電影與社會", teacher: "範例老師丙", dept: "通識教育中心", mode: "quick", push: 4.5, likes: 4, createdAt: now - 1 * day }),
  demo({ id: "demo-10", courseId: "sample-3", courseName: "行銷管理", teacher: "範例老師乙", dept: "企業管理學系", sweet: 4, easy: 3.5, content: 4, push: 3.8, pushSource: "system", text: "【示範評價】小組報告為主。", checks: { homework: false, report: true, exam: true, attendance: true, group: true }, likes: 3, createdAt: now - 3 * day }),
];
