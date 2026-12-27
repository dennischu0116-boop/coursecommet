"use client";
import { useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile 人機驗證介面。
 * 設定 NEXT_PUBLIC_TURNSTILE_SITE_KEY 後顯示驗證元件並回傳 token；
 * 未設定時跳過（顯示標示），本機示範模式可直接發文。
 * 正式環境 token 需送 Cloud Function verifyTurnstile 以 secret 驗證
 * （TURNSTILE_SECRET_KEY 只放 Functions 環境/secret，絕不進 repo 或前端）。
 */
export const turnstileEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!turnstileEnabled || !ref.current) return;
    let widgetId = "";
    const render = () => {
      if (ref.current && window.turnstile) {
        widgetId = window.turnstile.render(ref.current, {
          sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
          callback: (t: string) => onToken(t),
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      }
    };
    if (window.turnstile) render();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = render;
      document.head.appendChild(s);
    }
    return () => { if (widgetId && window.turnstile) window.turnstile.remove(widgetId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!turnstileEnabled) {
    return <p className="demo-tag">人機驗證尚未設定（Turnstile），目前以裝置節流與檢舉機制防灌水</p>;
  }
  return <div ref={ref} style={{ margin: "12px 0" }} />;
}
