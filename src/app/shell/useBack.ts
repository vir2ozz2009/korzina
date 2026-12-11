import { useRouter, useRouterState } from "@tanstack/react-router";
import { takeCustomerSource } from "./customer-navigation";
import { canGoBack } from "./navigation";

export function useBack(fallback = "/") {
  const router = useRouter();
  const index = useRouterState({ select: (state) => state.location.state.__TSR_index });
  return () => {
    const href = router.state.location.href;
    if (href.startsWith("/seller")) {
      const source = takeCustomerSource(router.state.location.pathname);
      if (source) {
        void router
          .navigate({ href: source.href, replace: true, resetScroll: false })
          .then(() => requestAnimationFrame(() => window.scrollTo({ top: source.top, behavior: "instant" })));
        return;
      }
      void import("./tab-history").then(async ({ sellerHistory, sellerTab }) => {
        const explicit = router.state.location.search.back;
        const targetHref = typeof explicit === "string" ? explicit : undefined;
        if (!targetHref && router.state.location.pathname === sellerTab(href)) return;
        const target = new URL(targetHref ?? sellerHistory.back(href), window.location.origin);
        if (target.origin !== window.location.origin) return;
        const current = new URL(href, window.location.origin);
        for (const key of ["shop", "store"]) {
          const value = current.searchParams.get(key);
          if (value && !target.searchParams.has(key)) target.searchParams.set(key, value);
        }
        const destination = target.pathname + target.search;
        await router.navigate({ href: destination, replace: true, resetScroll: false });
        requestAnimationFrame(() => window.scrollTo({ top: sellerHistory.position(destination), behavior: "instant" }));
      });
      return;
    }
    if (["/checkout/done"].includes(router.state.location.pathname)) {
      void router.navigate({ to: "/", search: (previous) => ({ shop: previous.shop }), replace: true });
      return;
    }
    if (canGoBack(index)) {
      const unsubscribe = router.subscribe("onResolved", () => {
        unsubscribe();
        if (/(?:^|&)tgWebAppData=/.test(router.state.location.hash)) {
          void router.navigate({ hash: "", replace: true, resetScroll: false });
        }
      });
      router.history.back();
    } else void router.navigate({ to: fallback, search: (previous) => ({ shop: previous.shop }), replace: true });
  };
}
