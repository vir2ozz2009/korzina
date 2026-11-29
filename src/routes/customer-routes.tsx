import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { search } from "./seller-route-search";

export const customerRoutes = [
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/personal-offers",
    validateSearch: (input): { store?: string; query?: string; filter?: "active" | "history" } => ({
      ...search(input),
      query: typeof input.query === "string" ? input.query.slice(0, 120) : undefined,
      filter: input.filter === "history" ? "history" : "active",
    }),
    staticData: { template: "list", transition: "push", title: "Личные предложения" },
    component: lazyRouteComponent(
      () => import("../features/seller/ui/customers/PersonalRegistryScreen"),
      "PersonalRegistryScreen",
    ),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/personal-offers/$id",
    validateSearch: search,
    staticData: { template: "list", transition: "push", title: "Личное предложение" },
    component: lazyRouteComponent(
      () => import("../features/seller/ui/customers/PersonalDetailScreen"),
      "PersonalDetailScreen",
    ),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/customers",
    validateSearch: (input): { store?: string; query?: string; inactiveDays?: string; source?: "winback" } => ({
      ...search(input),
      query: typeof input.query === "string" ? input.query.slice(0, 120) : undefined,
      source: input.source === "winback" ? "winback" : undefined,
      inactiveDays:
        typeof input.inactiveDays === "string" &&
        /^[1-9]\d*$/u.test(input.inactiveDays) &&
        Number.isSafeInteger(Number(input.inactiveDays))
          ? input.inactiveDays
          : undefined,
    }),
    staticData: { template: "list", transition: "push", title: "Покупатели" },
    component: lazyRouteComponent(() => import("../features/seller/ui/customers/CustomersScreen"), "CustomersScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/customers/$id",
    validateSearch: search,
    staticData: { template: "list", transition: "push", title: "Покупатель" },
    component: lazyRouteComponent(() => import("../features/seller/ui/customers/CustomerScreen"), "CustomerScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/customers/$id/orders",
    validateSearch: (
      input,
    ): { store?: string; filter?: "all" | "active" | "completed" | "cancelled"; mode?: "chat" } => ({
      ...search(input),
      filter:
        input.filter === "active" || input.filter === "completed" || input.filter === "cancelled"
          ? input.filter
          : "all",
      mode: input.mode === "chat" ? "chat" : undefined,
    }),
    staticData: { template: "list", transition: "push", title: "Заказы покупателя" },
    component: lazyRouteComponent(
      () => import("../features/seller/ui/customers/CustomerOrdersScreen"),
      "CustomerOrdersScreen",
    ),
  }),
];
