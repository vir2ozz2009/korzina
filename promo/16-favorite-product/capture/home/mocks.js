const empty = () => ({});
module.exports = {
  bootstrap: { name: "Лавка у Марины", features: { favoriteProduct: true } },
  cabinetStorefront: false,
  telegramLaunch: null,
  hasBuyerMarker: () => true,
  buyerSessionEpoch: () => 1,
  errorKind: () => null,
  useActiveOrders: empty,
  useContact: () => ({ data: { telegramLinked: true } }),
  useRegular: empty,
  useCashbackBalance: empty,
  useFavorites: () => ({ selected: new Set(), ids: [] }),
  usePublicTerms: () => ({
    data: {
      program: {
        startMode: "immediate",
        changeDays: 7,
        durationDays: 7,
        rateBps: 2000,
        assortment: { mode: "selected", productIds: ["granola", "milk"] },
      },
    },
  }),
  useOfferSignals: empty,
  usePointerFocus: () => null,
  useRouter: empty,
  useCart: () => ({ query: { data: { count: 0, totalMinor: 0, currency: "RUB" } } }),
  useNavigate:
    () =>
    ({ to }) => {
      window.destination = to;
    },
};
