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
import { ShowcaseBannerContext } from "../../shared/showcase-banner";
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
export default function ShowcaseShell({ failure }: { failure?: () => void }) {
  useViewport();
  const router = useRouter();
  const location = useRouterState({ select: (state) => state.location });
  const matchedPath = useRouterState({ select: (state) => state.matches.at(-1)?.pathname ?? "" });
  const store = exampleStore();
  const [generation, setGeneration] = useState("");
  const currentGeneration = useRef("");
  const [unavailablePath, setUnavailablePath] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  const banner = useRef<HTMLDivElement>(null);
  const home = useCallback(() => router.navigate({ to: "/seller", replace: true, ignoreBlocker: true }), [router]);
  const load = useCallback(async () => {
    try {
      const before = currentGeneration.current;
      const value = await store.open();
      currentGeneration.current = value.generation;
      setNotice(store.notice);
      setError("");
      if ((before && before !== value.generation) || (!before && store.notice === refreshed)) {
        await router.options.context?.qc.cancelQueries({ predicate: (q) => q.queryKey.includes(shop.slug) });
        router.options.context?.qc.removeQueries({ predicate: (q) => q.queryKey.includes(shop.slug) });
        setUnavailablePath("");
        await home();
      } else void router.options.context?.qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(shop.slug) });
      setGeneration(value.generation);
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
    const unavailableEntity = (event: Event) =>
      setUnavailablePath((event as CustomEvent<string>).detail.replace(/^\/showcase/u, ""));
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
      setResetFailed(false);
      setError("");
      await home();
    } catch (failure) {
      setResetFailed(true);
      setNotice((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // During navigation the URL can change before route matches commit. Never mount
  // the previous excluded screen under the new supported URL.
  const unavailable = !supported(location.pathname) || !supported(matchedPath) || unavailablePath === location.pathname;
  const bannerContent = (
    <section
      className="shrink-0 border-b border-border bg-card px-3 pt-(--safe-top)"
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
        <Button variant="ghost" onClick={resetFailed ? () => void reset() : load}>
          Повторить
        </Button>
      )}
    </section>
  );
  return (
    <ShowcaseBannerContext value={{ banner: bannerContent, generation }}>
      <FeatureProvider
        shop={{
          id: shop.id,
          features: {
            cashback: false,
            madeToOrder: true,
            restockAsk: true,
            favoriteProduct: false,
            maps: false,
            promotions: true,
          },
        }}
      >
        <ToastProvider>
          <ShopNavigation>
            <div
              className="mx-auto min-h-(--app-height) max-w-(--content-max) overflow-x-clip pl-(--safe-left) pr-(--safe-right) pb-[calc(var(--seller-tab-height)+var(--safe-bottom))] [--tab-height:var(--seller-tab-height)]"
              data-seller="true"
            >
              <div ref={banner} className="sticky top-0 z-40">
                {bannerContent}
              </div>
              {failure ? (
                <Screen header={<Header title="Демонстрация" />}>
                  <EmptyState title="Не удалось открыть пример" action="Повторить" onAction={failure} />
                </Screen>
              ) : error || !generation ? (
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
    </ShowcaseBannerContext>
  );
}
