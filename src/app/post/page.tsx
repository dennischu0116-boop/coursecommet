"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppData, upsertReview } from "@/lib/store";
import type { Course, Review, ScoreKey } from "@/lib/types";
import { SCORE_META } from "@/lib/types";
import { useAuthState } from "@/lib/auth";
import { findExistingReview } from "@/lib/account";
import { checkClientRateLimit } from "@/lib/ratelimit";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";

const VALUES = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function ScorePicker({ k, value, onChange }: { k: ScoreKey; value: number | null; onChange: (v: number) => void }) {
  return (
    <div>
      <label style={{ color: SCORE_META[k].color }}>{SCORE_META[k].label} <span className="muted small">{SCORE_META[k].desc}</span></label>
      <div className="score-row">
        {VALUES.map((v) => (
          <button type="button" key={v} className={value === v ? "score-btn selected" : "score-btn"} onClick={() => onChange(v)}>{v}</button>
        ))}
      </div>
    </div>
  );
}

function PostForm() {
  const params = useSearchParams();
  const router = useRouter();
  const data = useAppData();
  const auth = useAuthState();
  const [turnstileToken, setTurnstileToken] = useState("");
  const editId = params.get("edit");
  const [q, setQ] = useState("");
  const [course, setCourse] = useState<Course | null>(null);
  const [mode, setMode] = useState<"quick" | "full">("full");
  const [scores, setScores] = useState<Record<ScoreKey, number | null>>({ sweet: null, easy: null, content: null, push: null });
  const [pushTouched, setPushTouched] = useState(false);
  const [identity, setIdentity] = useState<"anonymous" | "nickname">("anonymous");
  const [nickname, setNickname] = useState("");
  const [text, setText] = useState("");
  const [teaching, setTeaching] = useState("");
  const [grading, setGrading] = useState("");
  const [suitableFor, setSuitableFor] = useState("");
  const [tags, setTags] = useState("");
  const [checks, setChecks] = useState({ homework: false, report: false, exam: false, attendance: false, group: false });
  const [error, setError] = useState("");

  const editing = editId ? data.reviews.find((r) => r.id === editId) : undefined;

  useEffect(() => {
    if (data.loading) return;
    if (editing) {
      setCourse(data.courses.find((c) => c.id === editing.courseId) ?? null);
      setMode(editing.mode);
      setScores({ sweet: editing.sweet, easy: editing.easy, content: editing.content, push: editing.push });
      setPushTouched(editing.pushSource === "author");
      setIdentity(editing.identity); setNickname(editing.nickname ?? "");
      setText(editing.text ?? ""); setTeaching(editing.teaching ?? "");
      setGrading(editing.grading ?? ""); setSuitableFor(editing.suitableFor ?? "");
      setTags(editing.tags.join(" ")); setChecks(editing.checks);
    } else if (params.get("course")) {
      setCourse(data.courses.find((c) => c.id === params.get("course")) ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.loading]);

  const systemPush = useMemo(() => {
    const { sweet, easy, content } = scores;
    return sweet != null && easy != null && content != null
      ? Math.round(((sweet + easy + content) / 3) * 10) / 10 : null;
  }, [scores]);
  const effectivePush = mode === "full" && !pushTouched ? systemPush : scores.push;
  const pushSource: Review["pushSource"] = mode === "full" && !pushTouched ? "system" : "author";

  const candidates = q.trim()
    ? data.courses.filter((c) => (c.nameZh + c.teacher + c.dept).includes(q.trim())).slice(0, 10) : [];

  async function submit() {
    if (!course) return setError("請先選擇課程");
    if (identity === "nickname" && !nickname.trim()) return setError("請填暱稱，或改選匿名");
    if (mode === "quick" && scores.push == null) return setError("快速評分請填推分");
    if (mode === "full" && (scores.sweet == null || scores.easy == null || scores.content == null))
      return setError("完整評分請填甜、涼、料");
    if (effectivePush == null) return setError("推分尚未填寫");
    if (turnstileEnabled && !turnstileToken) return setError("請先完成人機驗證");
    const rate = checkClientRateLimit("post");
    if (!rate.ok) return setError(`操作太頻繁，請 ${rate.waitSec} 秒後再送出`);
    // 一人一課一則：登入以帳號（uid）認定，未登入以裝置認定；已有評價改為編輯原評價
    const existing = editing ?? findExistingReview(data.reviews, course.id, auth.user?.uid ?? null, data.device);
    const now = Date.now();
    const review: Review = {
      id: existing?.id ?? crypto.randomUUID(),
      courseId: course.id, courseName: course.nameZh, teacher: course.teacher, dept: course.dept,
      semester: course.semester, mode,
      sweet: mode === "full" ? scores.sweet : null,
      easy: mode === "full" ? scores.easy : null,
      content: mode === "full" ? scores.content : null,
      push: effectivePush, pushSource, identity,
      nickname: identity === "nickname" ? nickname.trim() : undefined,
      text: text.trim() || undefined, teaching: teaching.trim() || undefined,
      grading: grading.trim() || undefined, suitableFor: suitableFor.trim() || undefined,
      tags: tags.split(/[\s,，#]+/).filter(Boolean), checks,
      status: existing?.status ?? "published",
      likes: existing?.likes ?? 0, reportCount: existing?.reportCount ?? 0,
      deviceId: data.device, ownerUid: auth.user?.uid ?? existing?.ownerUid ?? null, createdAt: existing?.createdAt ?? now, updatedAt: now,
    };
    await upsertReview(review, data.reviews);
    router.push(`/courses/${encodeURIComponent(course.id)}`);
  }

  return (
    <div>
      <h1>{editing ? "編輯評價" : "評分"}</h1>
      <h2>1. 選擇課程</h2>
      {course ? (
        <div className="card row between">
          <span><b>{course.nameZh}</b><span className="muted">・{course.teacher}・{course.dept}</span></span>
          {!editing && <button className="text-btn" onClick={() => setCourse(null)}>重選</button>}
        </div>
      ) : (
        <>
          <input placeholder="搜尋課名或老師…" value={q} onChange={(e) => setQ(e.target.value)} />
          {candidates.map((c) => (
            <div key={c.id} className="rank-row" onClick={() => setCourse(c)} style={{ cursor: "pointer", marginTop: 8 }}>
              <span>{c.nameZh}<span className="muted small">・{c.teacher}・{c.dept}</span></span>
            </div>
          ))}
        </>
      )}

      <h2>2. 評分</h2>
      <div className="tabs">
        <button className={mode === "quick" ? "tab active" : "tab"} onClick={() => setMode("quick")}>快速評分（只填推）</button>
        <button className={mode === "full" ? "tab active" : "tab"} onClick={() => setMode("full")}>完整評分（甜涼料）</button>
      </div>
      {mode === "full" && (
        <>
          {(["sweet", "easy", "content"] as ScoreKey[]).map((k) => (
            <ScorePicker key={k} k={k} value={scores[k]} onChange={(v) => setScores({ ...scores, [k]: v })} />
          ))}
          <p className="small muted">
            系統建議推分：{systemPush?.toFixed(1) ?? "填完甜涼料後自動計算"}
            {pushTouched ? "（你已手動調整，標示為作者自填）" : "（標示為系統平均）"}
          </p>
          {!pushTouched
            ? <button className="btn secondary" onClick={() => { setPushTouched(true); setScores({ ...scores, push: systemPush }); }}>自己調整推薦度</button>
            : <ScorePicker k="push" value={scores.push} onChange={(v) => setScores({ ...scores, push: v })} />}
        </>
      )}
      {mode === "quick" && (
        <ScorePicker k="push" value={scores.push} onChange={(v) => setScores({ ...scores, push: v })} />
      )}

      <h2>3. 心得（全部選填）</h2>
      <label>顯示身分</label>
      <div className="tabs">
        <button className={identity === "anonymous" ? "tab active" : "tab"} onClick={() => setIdentity("anonymous")}>匿名</button>
        <button className={identity === "nickname" ? "tab active" : "tab"} onClick={() => setIdentity("nickname")}>暱稱</button>
      </div>
      {identity === "nickname" && <input placeholder="顯示暱稱（不代表身分驗證）" value={nickname} onChange={(e) => setNickname(e.target.value)} />}
      <details style={{ marginTop: 14 }}>
        <summary>寫心得與更多欄位（選填）</summary>
        <label>心得</label><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        <label>上課方式</label><textarea rows={2} value={teaching} onChange={(e) => setTeaching(e.target.value)} />
        <label>評分方式</label><textarea rows={2} value={grading} onChange={(e) => setGrading(e.target.value)} />
        <label>適合誰</label><input value={suitableFor} onChange={(e) => setSuitableFor(e.target.value)} />
        <label>標籤（空白分隔）</label><input placeholder="例如 跨院選修 ESP" value={tags} onChange={(e) => setTags(e.target.value)} />
        <label>課程負擔勾選</label>
        <div className="row wrap gap">
          {([["homework", "作業"], ["report", "報告"], ["exam", "考試"], ["attendance", "點名"], ["group", "小組合作"]] as const).map(([k, label]) => (
            <button type="button" key={k} className={checks[k] ? "score-btn selected" : "score-btn"}
              onClick={() => setChecks({ ...checks, [k]: !checks[k] })}>有{label}</button>
          ))}
        </div>
      </details>
      <Turnstile onToken={setTurnstileToken} />
      {auth.user
        ? <p className="small muted">已登入 {auth.user.email}，評價將以帳號認定（一帳號一門課一則）。</p>
        : <p className="small muted">未登入以這台裝置認定（一裝置一門課一則），登入後可認領。</p>}
      {error && <p style={{ color: "#c92a2a", fontWeight: 700 }}>{error}</p>}
      <button className="btn" onClick={submit} style={{ width: "100%", marginTop: 16 }}>
        {editing ? "儲存修改" : "送出評價（直接上架）"}
      </button>
    </div>
  );
}

export default function PostPage() {
  return <Suspense><PostForm /></Suspense>;
}
