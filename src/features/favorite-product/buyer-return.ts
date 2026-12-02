import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { canGoBack } from "../../app/shell/navigation";
import { useBack } from "../../app/shell/useBack";

const key = "korzina:favorite-return";
let trigger = "";
export function noteChoiceSuccess() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (saved) sessionStorage.setItem(key, JSON.stringify({ ...saved, committed: true }));
  } catch {}
}
export function saveChoiceOrigin() {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ href: location.pathname + location.search, top: window.scrollY, trigger }),
    );
  } catch {}
}
export function useChoiceBack() {
  const router = useRouter();
  const fallback = useBack("/profile/favorite-product");
  const index = useRouterState({ select: (s) => s.location.state.__TSR_index });
  return () => {
    if (!canGoBack(index)) {
      try {
        const href = JSON.parse(sessionStorage.getItem(key) ?? "null")?.href;
        if (typeof href === "string") {
          const origin = new URL(href, location.origin);
          const shop = new URLSearchParams(location.search).get("shop");
          if (
            origin.origin === location.origin &&
            origin.searchParams.get("shop") === shop &&
            (/^\/p\/[^/]+$/u.test(origin.pathname) || ["/cart", "/profile/favorite-product"].includes(origin.pathname))
          ) {
            void router.navigate({ href: origin.pathname + origin.search, replace: true, resetScroll: false });
            return;
          }
        }
      } catch {}
    }
    fallback();
  };
}
export function useChoiceReturn() {
  useEffect(() => {
    const record = (e: Event) => {
      const control = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-favorite-trigger]") : null;
      if (control) trigger = control.dataset.favoriteTrigger ?? "";
    };
    document.addEventListener("click", record, true);
    return () => document.removeEventListener("click", record, true);
  }, []);
  useEffect(() => {
    let saved: { href: string; top: number; trigger?: string; committed?: boolean } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    } catch {}
    if (!saved || saved.href !== location.pathname + location.search || !Number.isFinite(saved.top)) return;
    const top = saved.top;
    // Wait for the original page's query boundary to mount the content after history navigation.
    const restore = () => {
      const target =
        (!saved?.committed || location.pathname !== "/cart"
          ? Array.from(document.querySelectorAll<HTMLElement>("[data-favorite-trigger]:not(:disabled)")).find(
              (el) => el.dataset.favoriteTrigger === saved?.trigger,
            )
          : null) ?? (saved?.committed ? document.querySelector<HTMLElement>("[data-favorite-return-row]") : null);
      if (!target) return false;
      target.focus({ preventScroll: true });
      window.scrollTo({ top, behavior: "instant" });
      try {
        sessionStorage.removeItem(key);
      } catch {}
      return true;
    };
    const observer = new MutationObserver(() => {
      if (restore()) observer.disconnect();
    });
    const frame = requestAnimationFrame(() => {
      if (!restore()) observer.observe(document.body, { childList: true, subtree: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
}
