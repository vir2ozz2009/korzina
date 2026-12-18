import { useEffect, useState } from "react";

export function useViewport() {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const telegram = window.Telegram?.WebApp;
    let stableHeight = innerHeight;
    const resize = () => {
      const editing = document.activeElement?.matches(
        'input:not([readonly]):not([type="checkbox"]):not([type="radio"]), textarea:not([readonly]), [contenteditable="true"]',
      );
      if (!editing) stableHeight = innerHeight;
      const height = telegram?.viewportHeight || viewport?.height || innerHeight;
      const base = Math.max(innerHeight, stableHeight, telegram?.viewportStableHeight || 0);
      setKeyboardOpen(!!editing && (!viewport || viewport.scale === 1) && base - height > 150);
      if (!window.Telegram?.WebApp)
        document.documentElement.style.setProperty("--app-height", `${viewport?.height ?? innerHeight}px`);
    };
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    telegram?.onEvent?.("viewportChanged", resize);
    document.addEventListener("focusin", resize);
    document.addEventListener("focusout", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      telegram?.offEvent?.("viewportChanged", resize);
      document.removeEventListener("focusin", resize);
      document.removeEventListener("focusout", resize);
    };
  }, []);
  return keyboardOpen;
}
