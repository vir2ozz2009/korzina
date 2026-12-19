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
    useQueryClient: () => ({ setQueryData: none, invalidateQueries: none }),
    useRouter: () => ({}),
    useRouterState: ({ select }) => select({ location: { pathname, href: pathname } }),
    useBlocker: () => ({}),
    // Local fixture only. Exercise SellerEditor's own publication handler without a transport.
    useFavoriteCommand: (_key, _request, onSuccess) => ({
      perform: (command) => {
        if (command.action !== "publish" || command.expectedRevision !== window.program.revision) {
          throw Error("Unexpected command in offline take");
        }
        const selected = command.terms.assortment.productIds;
        window.program = {
          ...window.program,
          published: command.terms,
          draft: null,
          revision: window.program.revision + 1,
          status: "active",
          selectedNames: Object.fromEntries(
            window.items.filter((item) => selected.includes(item.productId)).map((item) => [item.productId, item.name]),
          ),
        };
        onSuccess(window.program, command);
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
