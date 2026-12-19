const none = () => null,
  pathname = "/seller/favorite-product",
  store = "marina";
const current = {
  store,
  slug: store,
  id: "shop",
  name: "Лавка у Марины",
  role: "member",
  teamRole: "manager",
  permissions: ["publish", "products", "orders", "payments", "chat"],
  timeZone: "Europe/Moscow",
};
module.exports = new Proxy(
  {
    useCabinet: () => ({ data: { current, telegramId: "training" } }),
    useCatalogNav: () => ({ params: new URLSearchParams("store=marina") }),
    useProgram: () => ({ data: window.program }),
    useSellerProducts: () => ({ data: { pages: [{ items: window.items }] } }),
    useQueryClient: () => ({}),
    useRouter: () => ({}),
    useRouterState: ({ select }) => select({ location: { pathname, href: pathname } }),
    useBlocker: () => ({}),
    useFavoriteCommand: () => ({
      perform: () => {
        throw Error("No remote mutation allowed");
      },
    }),
    sellerRequest: none,
    useSellerOrderBadge: () => ({ data: { count: 0 } }),
    useViewport: () => false,
    sellerShowcase: false,
    useShowcaseBanner: none,
    LeaveProgram: none,
    PendingProgram: none,
    Feedback: none,
  },
  {
    get(target, key) {
      return key in target ? target[key] : none;
    },
  },
);
