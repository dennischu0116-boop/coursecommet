"use client";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { getFirebaseAuth, firebaseEnabled } from "./firebase";

/**
 * 學校信箱驗證登入（email link）。
 * 安全底線：絕對不收集選課系統 / SSO 密碼，網站不碰學校密碼。
 * 只允許 @student.nsysu.edu.tw；前端檢查之外，firestore.rules 也以
 * email_verified + 信箱網域再驗證一次。
 * 未設定 Firebase 時所有函式安全回傳 null / 丟出清楚錯誤，本機示範模式不受影響。
 */
export const SCHOOL_EMAIL_DOMAIN = "@student.nsysu.edu.tw";
const EMAIL_KEY = "hkt-email-for-signin";

export function isSchoolEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(SCHOOL_EMAIL_DOMAIN);
}

export async function sendSchoolEmailLink(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!isSchoolEmail(normalized)) throw new Error(`請使用 ${SCHOOL_EMAIL_DOMAIN} 學校信箱`);
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase 尚未設定，登入功能尚未啟用");
  const { sendSignInLinkToEmail } = await import("firebase/auth");
  await sendSignInLinkToEmail(auth, normalized, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: true,
  });
  localStorage.setItem(EMAIL_KEY, normalized);
}

/** 目前網址是否為 email link 回跳。未設定 Firebase 時回傳 false。 */
export async function isEmailLinkCallback(href?: string): Promise<boolean> {
  const auth = getFirebaseAuth();
  if (!auth) return false;
  const { isSignInWithEmailLink } = await import("firebase/auth");
  return isSignInWithEmailLink(auth, href ?? window.location.href);
}

export function storedSignInEmail(): string {
  try { return localStorage.getItem(EMAIL_KEY) ?? ""; } catch { return ""; }
}

/**
 * 完成 email link 登入。email 省略時用寄送連結時存下的信箱；
 * 若使用者在另一台裝置點連結，localStorage 沒有信箱，需由 UI 請使用者再輸入一次。
 */
export async function completeEmailLinkSignIn(email?: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase 尚未設定，登入功能尚未啟用");
  const normalized = (email ?? storedSignInEmail()).trim().toLowerCase();
  if (!normalized) throw new Error("請再輸入一次你的學校信箱，以完成登入確認");
  if (!isSchoolEmail(normalized)) throw new Error(`只允許 ${SCHOOL_EMAIL_DOMAIN} 學校信箱登入`);
  const { isSignInWithEmailLink, signInWithEmailLink, signOut } = await import("firebase/auth");
  if (!isSignInWithEmailLink(auth, window.location.href)) {
    throw new Error("這個連結不是有效的登入連結，或已過期，請重新寄送驗證連結");
  }
  const cred = await signInWithEmailLink(auth, normalized, window.location.href);
  if (!cred.user.email || !isSchoolEmail(cred.user.email)) {
    await signOut(auth);
    throw new Error(`只允許 ${SCHOOL_EMAIL_DOMAIN} 學校信箱登入`);
  }
  localStorage.removeItem(EMAIL_KEY);
  window.history.replaceState(null, "", window.location.pathname);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  const { signOut } = await import("firebase/auth");
  await signOut(auth);
}

export interface AuthState { user: User | null; loading: boolean; enabled: boolean }

/** 登入狀態 hook。未設定 Firebase 時 user 永遠 null、loading 直接結束。 */
export function useAuthState(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(firebaseEnabled);
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) { setLoading(false); return; }
    let unsub = () => {};
    (async () => {
      const { onAuthStateChanged } = await import("firebase/auth");
      unsub = onAuthStateChanged(auth, (u) => {
        setUser(u && u.email && isSchoolEmail(u.email) ? u : null);
        setLoading(false);
      });
    })();
    return () => unsub();
  }, []);
  return { user, loading, enabled: firebaseEnabled };
}
