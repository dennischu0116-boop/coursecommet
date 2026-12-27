"use client";
import { useEffect, useMemo, useState } from "react";
import type { Course, ExternalScore } from "@/lib/types";
import {
  parseManualImport, matchCourses, autoMatch, externalScoreKey,
  type ImportCandidate,
} from "@/lib/manualImport";
import {
  loadExternalScores, saveExternalScores, setExternalScoreStatus, deleteExternalScore,
} from "@/lib/externalScores";

interface Draft extends ImportCandidate {
  courseId: string | null;
  search: string;
}

const fmtScore = (v: number | null) => (v == null ? "—" : v.toFixed(1));
const parseScoreInput = (v: string): number | null => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? Math.round(n * 10) / 10 : null;
};

/**
 * 管理後台手動匯入外部分數：
 * 管理員貼上文章文字 → 系統只截取課程與甜/涼/推 → 預覽修正課程對應 → 儲存。
 * 只存分數與來源連結，不存文章全文、不存作者身分；
 * 外部參考分數與站內評價分開，不計入站內平均與排行榜。
 */
export default function ManualImport({
  courses, canEdit, createdBy,
}: {
  courses: Course[];
  canEdit: boolean;
  createdBy: string;
}) {
  const [text, setText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceLabel, setSourceLabel] = useState("Dcard");
  const [semester, setSemester] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [existing, setExisting] = useState<ExternalScore[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    try { setExisting(await loadExternalScores()); } catch { /* 後台清單讀取失敗時保持空 */ }
  }
  useEffect(() => { void reload(); }, []);

  const existingKeys = useMemo(() => new Set(existing.map(externalScoreKey)), [existing]);

  function handleParse() {
    const candidates = parseManualImport(text);
    setDrafts(candidates.map((c) => ({
      ...c,
      courseId: autoMatch(matchCourses(c, courses))?.id ?? null,
      search: "",
    })));
    setMessage(candidates.length
      ? `解析出 ${candidates.length} 筆候選，請逐筆確認課程對應與分數後再儲存。原文不會被保存。`
      : "沒有解析出課程與分數，請確認貼上內容包含課名與甜/涼/推薦分數。");
  }

  function updateDraft(i: number, patch: Partial<Draft>) {
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }

  function draftKey(d: Draft): string {
    return externalScoreKey({
      courseId: d.courseId, courseName: d.courseName, teacher: d.teacher,
      sourceUrl: sourceUrl.trim() || undefined,
    });
  }

  async function handleSave() {
    const valid = drafts.filter((d) => d.courseName.trim() && (d.sweet != null || d.cool != null || d.push != null));
    if (valid.length === 0) { setMessage("沒有可儲存的候選（需課名與至少一項分數）。"); return; }
    setBusy(true);
    try {
      const result = await saveExternalScores(valid.map((d) => {
        const course = courses.find((c) => c.id === d.courseId);
        return {
          courseId: d.courseId,
          courseName: course?.nameZh ?? d.courseName.trim(),
          teacher: course?.teacher ?? d.teacher.trim(),
          sweet: d.sweet, cool: d.cool, push: d.push,
          semester: semester.trim() || undefined,
          sourceUrl: sourceUrl.trim() || undefined,
          sourceLabel: sourceLabel.trim() || "外部來源",
          status: d.courseId ? ("active" as const) : ("pending" as const),
          createdBy,
        };
      }), existing);
      setMessage(
        `已儲存 ${result.saved.length} 筆外部參考分數` +
        (result.duplicates.length ? `；${result.duplicates.length} 筆與既有來源+課程重複，已跳過。` : "。") +
        (result.saved.some((s) => s.status === "pending") ? "未對應課程者標記為待對應，不會顯示在課程頁。" : "")
      );
      setDrafts([]);
      setText("");
      await reload();
    } catch {
      setMessage("儲存失敗，請確認管理員權限與 Firebase 設定後再試。");
    } finally { setBusy(false); }
  }

  return (
    <div>
      <h2>手動匯入外部分數</h2>
      <p className="small muted">
        貼上文章文字，系統只截取課程與甜／涼／推分數供你確認；
        <b>不保存文章全文、不保存作者暱稱／卡稱</b>，只存分數與來源連結。
        外部參考分數與站內評價分開顯示，不計入站內平均與排行榜，「料」留空。
        請勿用爬蟲整批蒐集；原作者要求移除時，可在下方清單隱藏或刪除。
      </p>
      <label>文章文字（僅供解析，不會保存）</label>
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={"例如：\n傅安德 醫學學術英文表達\n甜度 5/5 涼度 4.5/5 推薦度 5/5"} />
      <div className="grid2">
        <div>
          <label>來源連結（選填）</label>
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div>
          <label>來源標籤</label>
          <input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} placeholder="Dcard" />
        </div>
      </div>
      <label>學期（選填，如 1142）</label>
      <input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="1142" />
      <p>
        <button className="btn" disabled={!canEdit || !text.trim()} onClick={handleParse}>解析分數</button>
      </p>
      {!canEdit && <p className="small muted">你的角色沒有內容管理權限（需 super 或 content）。</p>}
      {message && <p className="small">{message}</p>}

      {drafts.map((d, i) => {
        const matches = matchCourses(d, courses);
        const searchResults = d.search.trim()
          ? courses.filter((c) => (c.nameZh + c.teacher + c.dept).includes(d.search.trim())).slice(0, 8)
          : [];
        const duplicate = existingKeys.has(draftKey(d)) ||
          drafts.slice(0, i).some((other) => draftKey(other) === draftKey(d));
        return (
          <div key={i} className="card">
            <div className="row between wrap gap">
              <b>候選 {i + 1}</b>
              <span className="small muted">信心 {Math.round(d.confidence * 100)}%{d.headerHint ? `・${d.headerHint}` : ""}</span>
            </div>
            {d.warnings.map((w) => <p key={w} className="small" style={{ color: "#e67700" }}>⚠ {w}</p>)}
            {duplicate && <p className="small" style={{ color: "#c2255c" }}>⚠ 與既有匯入重複（同一來源連結＋課程），儲存時會跳過。</p>}
            <div className="grid2">
              <div>
                <label>課名</label>
                <input value={d.courseName} onChange={(e) => updateDraft(i, { courseName: e.target.value })} />
              </div>
              <div>
                <label>老師</label>
                <input value={d.teacher} onChange={(e) => updateDraft(i, { teacher: e.target.value })} />
              </div>
            </div>
            <div className="grid2">
              {(["sweet", "cool", "push"] as const).map((f) => (
                <div key={f}>
                  <label>{{ sweet: "甜", cool: "涼", push: "推" }[f]}</label>
                  <input inputMode="decimal" value={d[f] ?? ""}
                    onChange={(e) => updateDraft(i, { [f]: parseScoreInput(e.target.value) })} />
                </div>
              ))}
              <div>
                <label>料</label>
                <input value="" disabled placeholder="外部來源無此項" />
              </div>
            </div>
            <label>對應課程</label>
            <select value={d.courseId ?? ""} onChange={(e) => updateDraft(i, { courseId: e.target.value || null })}>
              <option value="">待對應（不顯示在課程頁）</option>
              {matches.map((m) => (
                <option key={m.course.id} value={m.course.id}>
                  {m.course.nameZh}・{m.course.teacher}・{m.course.dept}（{m.reason}）
                </option>
              ))}
              {d.courseId && !matches.some((m) => m.course.id === d.courseId) && (() => {
                const c = courses.find((x) => x.id === d.courseId);
                return c ? <option value={c.id}>{c.nameZh}・{c.teacher}・{c.dept}（手動選擇）</option> : null;
              })()}
            </select>
            <label>手動搜尋選課</label>
            <input value={d.search} onChange={(e) => updateDraft(i, { search: e.target.value })}
              placeholder="輸入課名或老師搜尋…" />
            {searchResults.map((c) => (
              <p key={c.id} className="small">
                <button className="text-btn" onClick={() => updateDraft(i, { courseId: c.id, search: "" })}>
                  選 {c.nameZh}・{c.teacher}・{c.dept}
                </button>
              </p>
            ))}
            <p>
              <button className="btn secondary" onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}>
                移除此候選
              </button>
            </p>
          </div>
        );
      })}
      {drafts.length > 0 && (
        <p>
          <button className="btn" disabled={!canEdit || busy} onClick={handleSave}>
            {busy ? "儲存中…" : `確認儲存 ${drafts.length} 筆`}
          </button>
        </p>
      )}

      <h3>已匯入的外部參考分數（{existing.length}）</h3>
      {existing.length === 0 && <p className="muted">尚無匯入紀錄。</p>}
      {existing.map((s) => (
        <div key={s.id} className="card">
          <b>{s.courseName}</b>
          <span className="muted">・{s.teacher}・甜 {fmtScore(s.sweet)} 涼 {fmtScore(s.cool)} 推 {fmtScore(s.push)}
            ・{s.status === "active" ? "顯示中" : s.status === "hidden" ? "已隱藏" : "待對應"}
            {s.semester ? `・${s.semester}` : ""}</span>
          <p className="small muted">
            來源：{s.sourceLabel}
            {s.sourceUrl && <>・<a href={s.sourceUrl} target="_blank" rel="noreferrer" style={{ color: "#c2255c" }}>原文連結</a></>}
          </p>
          <div className="row gap wrap">
            {s.status !== "hidden" && (
              <button className="btn secondary" disabled={!canEdit}
                onClick={async () => { await setExternalScoreStatus(s.id, "hidden", existing); await reload(); }}>
                隱藏
              </button>
            )}
            {s.status === "hidden" && s.courseId && (
              <button className="btn secondary" disabled={!canEdit}
                onClick={async () => { await setExternalScoreStatus(s.id, "active", existing); await reload(); }}>
                恢復顯示
              </button>
            )}
            <button className="btn secondary" disabled={!canEdit}
              onClick={async () => {
                if (confirm(`刪除「${s.courseName}」這筆外部參考分數？`)) {
                  await deleteExternalScore(s.id, existing); await reload();
                }
              }}>
              刪除
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
