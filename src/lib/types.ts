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
