import { useRouter, useRouterState } from "@tanstack/react-router";
import { BadgePercent, Boxes, House, MoreHorizontal, Package, Wallet } from "lucide-react";
import { type CSSProperties, useEffect, useLayoutEffect, useRef } from "react";
import { useSellerOrderBadge } from "../../features/seller/orders-api";
import type { Permission } from "../../shared/contracts/auth";
import { sellerShowcase } from "../../shared/showcase";
import { clearCustomerSources } from "./customer-navigation";
import { sellerHistory, sellerTab } from "./tab-history";

import { useViewport } from "./useViewport";

const tabs = [
  { path: "/seller", title: "Главная", Icon: House },
  { path: "/seller/orders", title: "Заказы", Icon: Package, permission: "orders" as const },
  { path: "/seller/products", title: "Товары", Icon: Boxes, permission: "products" as const },
  { path: "/seller/money", title: "Деньги", Icon: Wallet, permission: "payments" as const },
  { path: "/seller/promotions", title: "Акции", Icon: BadgePercent, promotions: true },
  { path: "/seller/more", title: "Ещё", Icon: MoreHorizontal },
];
export function SellerTabs({
  store = "",
  permissions,
  promotions,
}: {
  store?: string;
  permissions?: Permission[];
  promotions?: boolean;
}) {
  const keyboardOpen = useViewport();
  const ref = useRef<HTMLElement>(null);
  const orders = !permissions || permissions.includes("orders") ? store : "";
  const badge = useSellerOrderBadge(orders);
  const router = useRouter();
  const location = useRouterState({ select: (state) => state.location });
  const active = sellerTab(location.pathname);
  useEffect(() => {
    sellerHistory.visit(location.href);
  }, [location.href]);
  const visible = tabs.filter(
    (tab) =>
      (!sellerShowcase || !["/seller/money", "/seller/more"].includes(tab.path)) &&
      (!("promotions" in tab) || promotions || permissions?.includes("publish")) &&
      (!tab.permission || !permissions || permissions.includes(tab.permission)),
  );
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || keyboardOpen) return;
    const root = document.documentElement;
    const measure = () => {
      root.style.setProperty("--seller-capsule-height", `${node.getBoundingClientRect().height}px`);
      root.style.setProperty("--seller-toast-bottom", "var(--seller-tab-height)");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--seller-toast-bottom");
    };
  }, [keyboardOpen]);
  if (keyboardOpen) return null;
  return (
    <nav
      ref={ref}
      aria-label="Кабинет продавца"
      className="smm-capsule"
      style={{ "--inactive": visible.length - 1 } as CSSProperties}
    >
      {visible.map(({ path, title, Icon }) => (
        <button
          key={path}
          type="button"
          aria-current={active === path ? "page" : undefined}
          aria-label={path === "/seller/orders" ? orderBadgeLabel(badge.data?.count) : title}
          className={active === path ? "smm-tab is-active" : "smm-tab"}
          onClick={async () => {
            clearCustomerSources();
            sellerHistory.savePosition(location.href, window.scrollY);
            const { href, top } = sellerHistory.destination(path, active);
            const url = new URL(href, window.location.origin);
            for (const key of ["shop", "store"]) {
              const current = key === "store" ? store : new URLSearchParams(location.searchStr).get(key);
              if (current) url.searchParams.set(key, current);
              else url.searchParams.delete(key);
            }
            await router.navigate({ href: url.pathname + url.search, resetScroll: false });
            requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
          }}
        >
          <span className="smm-tab-content" aria-hidden="true">
            <span className="smm-tab-icon">
              <Icon size={22} />
              {path === "/seller/orders" && !!badge.data?.count && (
                <span className="smm-badge">{badge.data.count > 99 ? "99+" : badge.data.count}</span>
              )}
            </span>
            {active === path && <span className="smm-tab-title">{title}</span>}
          </span>
        </button>
      ))}
    </nav>
  );
}

export function orderBadgeLabel(count?: number | null) {
  if (!count || count < 0) return "Заказы";
  const last = count % 10,
    lastTwo = count % 100;
  const singular = last === 1 && lastTwo !== 11;
  const noun =
    lastTwo >= 11 && lastTwo <= 14 ? "заказов" : last === 1 ? "заказ" : last >= 2 && last <= 4 ? "заказа" : "заказов";
  return `Заказы, ${singular ? "требует" : "требуют"} действия: ${count} ${noun}`;
}
