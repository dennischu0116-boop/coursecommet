"use client";
import { useState } from "react";
import { sendSchoolEmailLink, SCHOOL_EMAIL_DOMAIN } from "@/lib/auth";
import { firebaseEnabled } from "@/lib/firebase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div>
      <h1>學校信箱登入</h1>
      <p className="muted">
        輸入你的 {SCHOOL_EMAIL_DOMAIN} 信箱，我們寄一封驗證連結給你，點連結即可登入。
        本站<b>不會</b>要求你輸入選課系統或學校 SSO 密碼。
      </p>
      {!firebaseEnabled && <p className="demo-tag">登入功能尚未啟用（Firebase 未設定），目前文章與收藏先存在這台裝置。</p>}
      <label>學校信箱</label>
      <input type="email" placeholder={`yourname${SCHOOL_EMAIL_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn" style={{ marginTop: 14 }} onClick={async () => {
        try { await sendSchoolEmailLink(email); setMsg("驗證連結已寄出，請到學校信箱點擊連結完成登入。"); }
        catch (e) { setMsg(e instanceof Error ? e.message : "寄送失敗，請稍後再試"); }
      }}>寄送驗證連結</button>
      {msg && <p>{msg}</p>}
      {/* TODO: 處理 email link 回跳完成登入（isSignInWithEmailLink / signInWithEmailLink），
          並把裝置文章、收藏、按讚合併到帳號。 */}
    </div>
  );
}
