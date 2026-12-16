import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { TemplatePending } from "../app/templates/TemplatePending";
import { catalogRoutes } from "./catalog-routes";
import { rootRoute } from "./root";

const variantsSearch = (search: Record<string, unknown>): { variants?: string } => ({
  variants: typeof search.variants === "string" ? search.variants : undefined,
});
const home = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: variantsSearch,
  staticData: { template: "home", transition: "tab", title: "Магазин", root: true },
  component: lazyRouteComponent(() => import("../features/catalog/ui/HomeScreen"), "HomeScreen"),
  pendingComponent: () => <TemplatePending template="home" />,
});
const product = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$id",
  validateSearch: (search: Record<string, unknown>): { variants?: string; variant?: string } => ({
    ...variantsSearch(search),
    variant: typeof search.variant === "string" ? search.variant : undefined,
  }),
  staticData: { template: "product", transition: "push", title: "Товар" },
  component: lazyRouteComponent(() => import("../features/catalog/ui/ProductScreen"), "ProductScreen"),
  pendingComponent: () => <TemplatePending template="product" />,
});
const details = createRoute({
  getParentRoute: () => product,
  path: "details",
  staticData: { template: "feedback", transition: "sheet", title: "Подробнее о товаре" },
  component: lazyRouteComponent(() => import("../features/catalog/ui/DetailsScreen"), "DetailsScreen"),
});
const about = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about",
  staticData: { template: "form", transition: "push", title: "О магазине" },
  component: lazyRouteComponent(() => import("../features/catalog/ui/AboutScreen"), "AboutScreen"),
});
const cart = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cart",
  staticData: { template: "checkout", transition: "push", title: "Корзина" },
  component: lazyRouteComponent(() => import("../features/cart/ui/CartScreen"), "CartScreen"),
});
const receiving = createRoute({
  getParentRoute: () => rootRoute,
  path: "/checkout/receiving",
  staticData: { template: "checkout", transition: "push", title: "Оформление" },
  component: lazyRouteComponent(() => import("../features/receiving/ui/ReceivingScreen"), "ReceivingScreen"),
});
const payment = createRoute({
  getParentRoute: () => rootRoute,
  path: "/checkout/payment",
  staticData: { template: "checkout", transition: "push", title: "Оформление" },
  component: lazyRouteComponent(() => import("../features/checkout/ui/PaymentScreen"), "PaymentScreen"),
});
const done = createRoute({
  getParentRoute: () => rootRoute,
  path: "/checkout/done",
  validateSearch: (search: Record<string, unknown>): { order?: number } => ({
    order: Number.isSafeInteger(Number(search.order)) && Number(search.order) > 0 ? Number(search.order) : undefined,
  }),
  staticData: { template: "feedback", transition: "push", title: false },
  component: lazyRouteComponent(() => import("../features/checkout/ui/DoneScreen"), "DoneScreen"),
});
const orderHistory = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders",
  staticData: { template: "list", transition: "push", title: "Мои заказы" },
  component: lazyRouteComponent(() => import("../features/orders/ui/OrderListScreen"), "OrderListScreen"),
});
const buyerOrder = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders/$number",
  validateSearch: (
    input,
  ): {
    repeat?: "1";
    changed?: string;
    focus?: "composition" | "time";
    proposal?: string;
    notificationAction?: "proof" | "pay" | "time" | "review";
  } => ({
    notificationAction: (["proof", "pay", "time", "review"] as const).find(
      (key) => input[key] === "1" || input[key] === 1,
    ),
    focus: input.focus === "composition" || input.focus === "time" ? input.focus : undefined,
    proposal: typeof input.proposal === "string" && input.proposal.length < 100 ? input.proposal : undefined,
    changed: typeof input.changed === "string" ? input.changed : undefined,
    repeat: input.repeat === "1" || input.repeat === 1 ? "1" : undefined,
  }),
  staticData: { template: "order", transition: "push", title: "Заказ" },
  component: lazyRouteComponent(() => import("../features/orders/ui/OrderScreen"), "OrderScreen"),
});
const buyerEditor = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders/$number/edit",
  staticData: { template: "order", transition: "push", title: "Изменить заказ" },
  component: lazyRouteComponent(() => import("../features/order-changes/ui/BuyerEditorScreen"), "BuyerEditorScreen"),
});
const buyerChanges = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders/$number/changes",
  staticData: { template: "order", transition: "push", title: "В заказе изменения" },
  component: lazyRouteComponent(() => import("../features/orders/ui/BuyerChangesScreen"), "BuyerChangesScreen"),
});
const buyerChatList = createRoute({
  getParentRoute: () => rootRoute,
  path: "/chats",
  staticData: { template: "list", transition: "push", title: "Сообщения" },
  component: lazyRouteComponent(() => import("../features/order-chat/ui/BuyerChats"), "BuyerInbox"),
});
const buyerChat = createRoute({
  getParentRoute: () => rootRoute,
  path: "/orders/$number/chat",
  staticData: { template: "feedback", transition: "push", title: "Чат с магазином" },
  component: lazyRouteComponent(() => import("../features/order-chat/ui/BuyerChats"), "BuyerChatScreen"),
});
const favorites = createRoute({
  getParentRoute: () => rootRoute,
  path: "/favorites",
  staticData: { template: "catalog", transition: "push", title: "Избранное" },
  component: lazyRouteComponent(() => import("../features/favorites/ui/FavoritesScreen"), "FavoritesScreen"),
});
const profile = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile",
  staticData: { template: "form", transition: "push", title: "Профиль" },
  component: lazyRouteComponent(() => import("../features/profile/ui/ProfileScreen"), "ProfileScreen"),
});
const profileOffers = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile/offers",
  validateSearch: (input): { offer?: string } => ({
    offer: typeof input.offer === "string" && input.offer.length <= 120 ? input.offer : undefined,
  }),
  staticData: { template: "list", transition: "push", title: "Мои предложения" },
  component: lazyRouteComponent(() => import("../features/profile/ui/OffersScreen"), "OffersScreen"),
});
const personalData = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile/data",
  staticData: { template: "form", transition: "push", title: "Мои данные" },
  component: lazyRouteComponent(() => import("../features/profile/ui/PersonalDataScreen"), "PersonalDataScreen"),
});
const cashback = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile/cashback",
  staticData: { template: "list", transition: "push", title: "Кэшбэк" },
  component: lazyRouteComponent(() => import("../features/cashback/ui/CashbackScreen"), "CashbackScreen"),
});
const addresses = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile/addresses",
  staticData: { template: "list", transition: "push", title: "Мои адреса" },
  component: lazyRouteComponent(() => import("../features/profile/ui/AddressesScreen"), "AddressesScreen"),
});
export const shopRoutes = [
  home,
  product.addChildren([details]),
  about,
  cart,
  receiving,
  payment,
  done,
  orderHistory,
  buyerOrder,
  buyerChanges,
  buyerEditor,
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/applications/$id",
    staticData: { template: "feedback", transition: "push", title: "Заявка" },
    component: lazyRouteComponent(
      () => import("../features/made-to-order/ui/ApplicationScreens"),
      "BuyerApplicationScreen",
    ),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/seller/applications/$id",
    validateSearch: (input): { store?: string } => ({
      store: typeof input.store === "string" ? input.store : undefined,
    }),
    staticData: { template: "feedback", transition: "push", title: "Заявка" },
    component: lazyRouteComponent(
      () => import("../features/seller/ui/orders/SellerApplicationScreen"),
      "SellerApplicationScreen",
    ),
  }),
  buyerChatList,
  buyerChat,
  favorites,
  profile,
  profileOffers,
  cashback,
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/profile/favorite-product",
    staticData: { template: "form", transition: "push", title: "Любимый товар" },
    component: lazyRouteComponent(() => import("../features/favorite-product/ui/FavoriteProfile"), "FavoriteProfile"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/favorite-product/choose",
    validateSearch: (s: Record<string, unknown>) => ({
      variant: typeof s.variant === "string" ? s.variant : undefined,
      renew: s.renew === true || undefined,
    }),
    staticData: { template: "list", transition: "push", title: "Выберите любимый товар" },
    component: lazyRouteComponent(() => import("../features/favorite-product/ui/FavoritePicker"), "FavoritePicker"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/profile/referrals",
    staticData: { template: "form", transition: "push", title: "Бонусы за друзей" },
    component: lazyRouteComponent(() => import("../features/referrals/ui/BuyerScreen"), "BuyerScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/invite/$token",
    staticData: { template: "form", transition: "push", title: "Бонусы за друзей" },
    component: lazyRouteComponent(() => import("../features/referrals/ui/InvitationScreen"), "InvitationScreen"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/profile/regular",
    staticData: { template: "form", transition: "push", title: "Регулярный заказ" },
    component: lazyRouteComponent(() => import("../features/regular-orders/ui/ProfileScreen"), "RegularProfileScreen"),
  }),
  personalData,
  addresses,
  ...catalogRoutes,
];
