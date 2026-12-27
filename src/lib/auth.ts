import { getFirebaseAuth } from "./firebase";

/**
 * 登入方向：學校信箱驗證（@student.nsysu.edu.tw）email link。
 * 安全底線：絕對不收集選課系統 / SSO 密碼，網站不碰學校密碼。
 * TODO（登入上線時完成）：
 *  1. Firebase Auth 啟用 Email Link，actionCodeSettings 指向 /login 完成頁。
 *  2. 只允許 @student.nsysu.edu.tw（前端檢查 + firestore.rules / Cloud Function 再驗證）。
 *  3. 登入後：文章所有權改以 uid 認定、裝置文章認領、一人一課一則改以帳號限制、
 *     按讚/收藏合併到帳號。
 */
export const SCHOOL_EMAIL_DOMAIN = "@student.nsysu.edu.tw";

export function isSchoolEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(SCHOOL_EMAIL_DOMAIN);
}

export async function sendSchoolEmailLink(email: string): Promise<void> {
  if (!isSchoolEmail(email)) throw new Error(`請使用 ${SCHOOL_EMAIL_DOMAIN} 學校信箱`);
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase 尚未設定，登入功能尚未啟用");
  const { sendSignInLinkToEmail } = await import("firebase/auth");
  await sendSignInLinkToEmail(auth, email.trim().toLowerCase(), {
    url: `${window.location.origin}/login`,
    handleCodeInApp: true,
  });
  localStorage.setItem("hkt-email-for-signin", email.trim().toLowerCase());
}
