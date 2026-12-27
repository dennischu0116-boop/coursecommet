"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  sendSchoolEmailLink, completeEmailLinkSignIn, isEmailLinkCallback,
  storedSignInEmail, signOutUser, useAuthState, SCHOOL_EMAIL_DOMAIN,
} from "@/lib/auth";
import { mergeDeviceDataToAccount } from "@/lib/account";
import { useAppData } from "@/lib/store";
import { firebaseEnabled } from "@/lib/firebase";

export default function LoginPage() {
  const auth = useAuthState();
  const data = useAppData();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [isCallback, setIsCallback] = useState(false);

  // email link 回跳：偵測到登入連結時自動完成登入並合併裝置資料
  useEffect(() => {
    (async () => {
      if (!firebaseEnabled) return;
      if (!(await isEmailLinkCallback())) return;
      setIsCallback(true);
      const stored = storedSignInEmail();
      if (!stored) {
        setMsg("請再輸入一次你的學校信箱，以完成登入確認。");
        return;
      }
      setBusy(true);
      try {
        const user = await completeEmailLinkSignIn(stored);
        const merged = await mergeDeviceDataToAccount(user, data.reviews, data.device);
        setMsg(`登入成功，已認領 ${merged.claimed} 則裝置文章，按讚 ${merged.likes}、收藏 ${merged.favs} 已合併到帳號。`);
        data.refresh();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "登入失敗，請重新寄送驗證連結");
      } finally { setBusy(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.loading]);

  async function confirmCallback() {
    setBusy(true);
    try {
      const user = await completeEmailLinkSignIn(email);
      const merged = await mergeDeviceDataToAccount(user, data.reviews, data.device);
      setMsg(`登入成功，已認領 ${merged.claimed} 則裝置文章，按讚 ${merged.likes}、收藏 ${merged.favs} 已合併到帳號。`);
      data.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "登入失敗，請重新寄送驗證連結");
    } finally { setBusy(false); }
  }

  return (
    <div>
      <h1>學校信箱登入</h1>
      <p className="muted">
        輸入你的 {SCHOOL_EMAIL_DOMAIN} 信箱，我們寄一封驗證連結給你，點連結即可登入。
        本站<b>不會</b>要求你輸入選課系統或學校 SSO 密碼。
      </p>
      {!firebaseEnabled && <p className="demo-tag">登入功能尚未啟用（Firebase 未設定），目前文章與收藏先存在這台裝置。</p>}
      {auth.user ? (
        <div className="card">
          <p>已登入：<b>{auth.user.email}</b></p>
          <p className="small muted">文章以帳號認定（一帳號一門課一則），按讚與收藏已合併到帳號。</p>
          <div className="row gap">
            <Link className="btn" href="/my">看我的文章</Link>
            <button className="btn secondary" onClick={async () => { await signOutUser(); setMsg("已登出。"); }}>登出</button>
          </div>
        </div>
      ) : (
        <>
          <label>學校信箱</label>
          <input type="email" placeholder={`yourname${SCHOOL_EMAIL_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} />
          {isCallback ? (
            <button className="btn" style={{ marginTop: 14 }} disabled={busy} onClick={confirmCallback}>
              {busy ? "登入中…" : "確認信箱並完成登入"}
            </button>
          ) : (
            <button className="btn" style={{ marginTop: 14 }} disabled={busy} onClick={async () => {
              setBusy(true);
              try { await sendSchoolEmailLink(email); setMsg("驗證連結已寄出，請到學校信箱點擊連結完成登入。"); }
              catch (e) { setMsg(e instanceof Error ? e.message : "寄送失敗，請稍後再試"); }
              finally { setBusy(false); }
            }}>寄送驗證連結</button>
          )}
        </>
      )}
      {msg && <p>{msg}</p>}
    </div>
  );
}
