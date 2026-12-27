export interface Course {
  id: string; // dept|courseNo|teacher 聚合鍵
  dept: string;
  courseNo: string;
  nameZh: string;
  nameEn?: string;
  teacher: string;
  credit?: number | null;
  compulsory?: boolean | null;
  semester?: string;
  semesters?: string[];
  grade?: string | null;
  classType?: string | null;
  room?: string | null;
  schedule?: Record<string, string> | null;
  english?: boolean | null;
  tags?: string[];
  remarks?: string | null;
  capacity?: number | null;
  enrolled?: number | null;
  remaining?: number | null;
}

export type ScoreKey = "sweet" | "easy" | "content" | "push";
export type ReviewStatus = "published" | "hidden" | "removed";

export interface Review {
  id: string;
  courseId: string;
  courseName: string;
  teacher: string;
  dept: string;
  semester?: string;
  mode: "quick" | "full";
  sweet: number | null;
  easy: number | null;
  content: number | null;
  push: number;
  pushSource: "system" | "author";
  identity: "anonymous" | "nickname";
  nickname?: string;
  text?: string;
  teaching?: string;
  grading?: string;
  suitableFor?: string;
  tags: string[];
  checks: { homework: boolean; report: boolean; exam: boolean; attendance: boolean; group: boolean };
  status: ReviewStatus;
  likes: number;
  reportCount: number;
  deviceId: string;
  ownerUid?: string | null; // 登入後認領/發文時寫入；未登入為 null，以 deviceId 認定
  isDemo?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Aggregate {
  count: number;
  push: number | null;
  sweet: number | null;
  easy: number | null;
  content: number | null;
  likes: number;
  latestAt: number;
}

export const SCORE_META: Record<ScoreKey, { label: string; desc: string; color: string }> = {
  sweet: { label: "甜", desc: "給分友善程度", color: "#e8590c" },
  easy: { label: "涼", desc: "作業、考試、出席等負擔輕鬆程度", color: "#1971c2" },
  content: { label: "料", desc: "上課內容實用度與收穫", color: "#2b8a3e" },
  push: { label: "推", desc: "總分／推薦程度", color: "#c2255c" },
};

export const RANKING_MIN_REVIEWS = 3;
export const REPORT_HIDE_THRESHOLD = 3;

export type AdminRole = "super" | "content" | "data";
export interface AdminProfile { uid: string; role: AdminRole; active: boolean; email?: string; createdAt?: number }
export interface UserProfile {
  uid: string; email: string; likes: string[]; favs: string[];
  claimedReviewIds: string[]; createdAt: number; updatedAt: number;
}
/** Cloud Function rebuildSnapshots 產生的彙總列（aggregates 文件內容）。 */
export interface AggregateRow extends Aggregate {
  kind: "course" | "teacher"; key: string;
  courseName?: string | null; teacher?: string | null; updatedAt?: number;
}
/**
 * 外部參考分數（管理員手動匯入）：只保存課程對應與分數、來源連結，
 * 絕不保存文章全文或作者身分；與站內評價分開，不計入站內平均與排行榜。
 * 「料」在外部來源通常沒有，固定不存（顯示時留空）。
 */
export type ExternalScoreStatus = "active" | "hidden" | "pending";
export interface ExternalScore {
  id: string;
  courseId: string | null; // null = 待對應
  courseName: string;
  teacher: string;
  sweet: number | null;
  cool: number | null;
  push: number | null;
  semester?: string;
  sourceUrl?: string;
  sourceLabel: string; // 例如 Dcard
  status: ExternalScoreStatus;
  createdBy: string; // 管理員 uid 或 demo
  createdAt: number;
  updatedAt: number;
}

export interface HomeSnapshot {
  updatedAt?: number; generatedAt?: string;
  courseCount?: number; teacherCount?: number; source?: string;
  hotCourses: AggregateRow[]; courseRanking: AggregateRow[];
  teacherRanking: AggregateRow[]; latestReviews: Review[];
}
