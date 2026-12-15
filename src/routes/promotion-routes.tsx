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
    path: "/seller/regular-orders",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Регулярные заказы" },
    component: lazyRouteComponent(() => import("../features/seller/ui/promo/R7ProgramScreen"), "R7ProgramScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/referrals",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Бонусы за друзей" },
    component: lazyRouteComponent(() => import("../features/seller/ui/promo/R7ProgramScreen"), "R7ProgramScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/favorite-product",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Любимый товар" },
    component: lazyRouteComponent(() => import("../features/seller/ui/promo/R7ProgramScreen"), "R7ProgramScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/cashback",
    validateSearch: search,
    staticData: { template: "form", transition: "push", title: "Кэшбэк" },
    component: lazyRouteComponent(() => import("../features/seller/ui/promo/R7ProgramScreen"), "R7ProgramScreen"),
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
      staticData: { template: "list", transition: "push", title: "Акции" },
      component: lazyRouteComponent(() => import("../features/seller/ui/promo/PromoScreen"), "PromoScreen"),
    }),
  ),
];
