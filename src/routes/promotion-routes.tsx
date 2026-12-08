import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { search } from "./seller-route-search";
export function promoBack(input: unknown) {
  return typeof input === "string" &&
    /^\/seller\/(?:promotions(?:\/[^/?#]+)?|referrals|regular-orders)(?:\?|$)/u.test(input)
    ? input
    : undefined;
}
export const promotionRoutes = [
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/broadcasts",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Рассылка" },
    component: lazyRouteComponent(() => import("../features/broadcasts/ui/BroadcastScreen"), "BroadcastScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/regular-orders",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Лояльность" },
    component: lazyRouteComponent(() => import("../features/regular-orders/ui/SellerScreen"), "SellerScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/referrals",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Бонусы за друзей" },
    component: lazyRouteComponent(() => import("../features/referrals/ui/SellerScreen"), "SellerScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/favorite-product",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Любимый товар" },
    component: lazyRouteComponent(() => import("../features/favorite-product/ui/SellerScreen"), "SellerScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/cashback",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Кэшбэк" },
    component: lazyRouteComponent(() => import("../features/cashback/seller"), "SellerCashbackScreen"),
  }),

  ...(["/seller/promotions", "/seller/promotions/$id"] as const).map((path) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      validateSearch: (input): { store?: string; customerId?: string } => ({
        ...search(input),
        customerId:
          typeof input.customerId === "string" && /^[a-zA-Z0-9_-]{1,120}$/u.test(input.customerId)
            ? input.customerId
            : undefined,
      }),
      staticData: { template: "list", transition: "push", title: "Продвижение" },
      component: lazyRouteComponent(() => import("../features/seller/ui/promo/PromoScreen"), "PromoScreen"),
    }),
  ),
];
