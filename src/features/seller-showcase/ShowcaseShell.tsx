import { Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header } from "../../app/shell/Header";
import { Screen } from "../../app/shell/Screen";
import { SellerTabs } from "../../app/shell/SellerTabs";
import { ShopNavigation } from "../../app/shell/ShopNavigation";
import { ToastProvider } from "../../app/shell/ToastProvider";
import { useViewport } from "../../app/shell/useViewport";
import type { Permission } from "../../shared/contracts/auth";
import { showcaseUnavailable } from "../../shared/showcase";
import { FeatureProvider } from "../../shared/useFeature";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { effects, shop } from "./adapter";
import { exampleStore, refreshed, restarted, upgradeError } from "./storage";

function supported(path: string) {
  return (
    /^\/seller\/?$/u.test(path) ||
    /^\/seller\/(?:orders(?:\/\d+)?|workday\/packing|products(?:\/(?!new(?:\/|$))[^/]+)?|promotions(?:\/(?!broadcasts(?:\/|$))[^/]+)?)\/?$/u.test(
      path,
    )
  );
}
export default function ShowcaseShell() {
  useViewport();
  const router = useRouter();
  const location = useRouterState({ select: (state) => state.location });
  const store = exampleStore();
  const [generation, setGeneration] = useState("");
  const currentGeneration = useRef("");
  const [unavailablePath, setUnavailablePath] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const banner = useRef<HTMLDivElement>(null);
  const home = useCallback(() => router.navigate({ to: "/seller", replace: true, ignoreBlocker: true }), [router]);
  const load = useCallback(async () => {
    try {
      const before = currentGeneration.current;
      const value = await store.open();
      currentGeneration.current = value.generation;
      setGeneration(value.generation);
      setNotice(store.notice);
      setError("");
      if ((before && before !== value.generation) || store.notice === refreshed) {
        void router.options.context?.qc.cancelQueries({ predicate: (q) => q.queryKey.includes(shop.slug) }).then(() => {
          router.options.context?.qc.removeQueries({
            predicate: (q) => q.queryKey.includes(shop.slug),
          });
          void home();
        });
      } else void router.options.context?.qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(shop.slug) });
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, [store, router, home]);
  useEffect(() => {
    load();
    effects.push({ kind: "background", target: "seller updates", outcome: "local" });
    const visible = () => {
      if (document.visibilityState === "visible") load();
    };
    const message = (event: Event) => setNotice((event as CustomEvent<string>).detail);
    const storage = (event: StorageEvent) => {
      if (event.key === "korzina:showcase:seller:example") load();
    };
    const unavailableEntity = () => setUnavailablePath(window.location.pathname.replace(/^\/showcase/u, ""));
    window.addEventListener("showcase:unavailable", unavailableEntity);
    window.addEventListener("focus", load);
    window.addEventListener("storage", storage);
    window.addEventListener("showcase:notice", message);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("showcase:unavailable", unavailableEntity);
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", storage);
      window.removeEventListener("showcase:notice", message);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [load]);
  useEffect(() => {
    const node = banner.current;
    if (!node) return;
    const observer = new ResizeObserver(() =>
      node.parentElement?.style.setProperty("--showcase-banner-height", `${node.offsetHeight}px`),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  async function reset() {
    setBusy(true);
    try {
      const next = await store.reset();
      await router.options.context?.qc.cancelQueries({
        predicate: (q) => q.queryKey.includes(shop.slug),
      });
      router.options.context?.qc.removeQueries({
        predicate: (q) => q.queryKey.includes(shop.slug),
      });
      currentGeneration.current = next.generation;
      setGeneration(next.generation);
      setUnavailablePath("");
      setNotice("");
      setError("");
      await home();
    } catch (failure) {
      setNotice((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const unavailable = !supported(location.pathname) || unavailablePath === location.pathname;
  return (
    <FeatureProvider
      shop={{ id: shop.id, features: { cashback: false, favoriteProduct: false, maps: false, promotions: true } }}
    >
      <ToastProvider>
        <ShopNavigation>
          <div
            className="mx-auto min-h-(--app-height) max-w-(--content-max) pb-[calc(var(--seller-tab-height)+var(--safe-bottom))] [--tab-height:var(--seller-tab-height)]"
            data-seller="true"
          >
            <section
              ref={banner}
              className="sticky top-0 z-40 border-b border-border bg-card px-3 pt-(--safe-top)"
              aria-label="Демонстрация кабинета"
            >
              <div className="flex flex-wrap items-center gap-x-3">
                <span className="text-small font-semibold">Демонстрация</span>
                <a
                  className="inline-flex min-h-11 items-center text-small text-primary-text"
                  href="https://t.me/vir2ozz"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Подключить свой магазин
                </a>
                <Button variant="ghost" className="ml-auto" disabled={busy} onClick={() => void reset()}>
                  Начать заново
                </Button>
              </div>
              {(notice || error) && (
                <p className="pb-2 text-small text-muted-foreground" role="status">
                  {error || notice}
                </p>
              )}
              {notice && notice !== restarted && notice !== showcaseUnavailable && !notice.startsWith("Попробуйте") && (
                <Button variant="ghost" onClick={load}>
                  Повторить
                </Button>
              )}
            </section>
            {error || !generation ? (
              <Screen header={<Header title="Демонстрация" />}>
                <EmptyState
                  title={error || "Открываем пример"}
                  action={error === upgradeError ? "Обновить страницу" : "Повторить"}
                  onAction={error === upgradeError ? () => window.location.reload() : load}
                />
              </Screen>
            ) : unavailable ? (
              <Screen
                header={<Header title="Демонстрация" />}
                after={<SellerTabs store={shop.slug} permissions={shop.permissions as Permission[]} promotions />}
              >
                <EmptyState title={showcaseUnavailable} action="На главную" onAction={() => void home()} />
              </Screen>
            ) : (
              <div key={generation}>
                <Outlet />
              </div>
            )}
          </div>
        </ShopNavigation>
      </ToastProvider>
    </FeatureProvider>
  );
}
