import { useEffect, useEffectEvent } from "react";
import type { TelegramBrowserAttempt } from "./telegram-browser-attempt";

export function useTelegramAttemptExpiry(attempt: TelegramBrowserAttempt | undefined, expired: () => void) {
  const onExpired = useEffectEvent(expired);
  useEffect(() => {
    if (!attempt) return;
    let handled = false;
    const check = () => {
      if (!handled && Date.now() >= attempt.expiresAt) {
        handled = true;
        onExpired();
      }
    };
    const timer = setTimeout(check, Math.max(0, attempt.expiresAt - Date.now()));
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [attempt]);
}
