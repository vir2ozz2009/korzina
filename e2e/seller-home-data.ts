import type { SellerPackingList, SellerPackingRow, SellerWorkday } from "../src/shared/contracts/workday";

const homeDay = "2026-12-09";
const asset =
  "https://storage.googleapis.com/storage.magicpath.ai/component-assets/481433935696515072/481456506773069824/";
const photo = {
  cro: "8fdeb9c4f552ef885469e9a8d89b5433c18bc95663a4d55446fd7e6dcedeef3a.webp",
  milk: "41ef82fea9731af8ec36940395eb88aebf9752f353ec01e2efc6121670afc287.webp",
  curd: "a701c0b700e37caedfeacdbcfe300fb7d82b6e76e5a1298c876ec359058605d4.webp",
};
const otherPhotos: Record<string, string> = {
  straw: "5b4c61a21f888321e2a086d797abf3783d38a99b45bf5d4a778f835f1f8f9392.webp",
  "cro-2": photo.cro,
  berry: "663ad897ebcf0ab0a39009a40c461c892fdd01fd4641ae0195c3b219b8959987.webp",
  cuc: "76672e866b464de4ca0b571311b83644d131048741a98af42940f9e75b94d416.webp",
  tomato: "e9c6ac306238daf87ab065df05eaae569fcb8bc4cb23850320ba6641717487a6.webp",
  pan: "f45a79d2ac4c83703c92c7d356184c07b8062a3982224f77eec8c7dcb0696de9.webp",
};
function product(id: string, name: string, variant: string, quantity: number, image?: string): SellerPackingRow {
  image ??= otherPhotos[id];
  return {
    productId: id,
    variantId: id,
    name,
    variant,
    quantity,
    orders: [{ number: 1042, name: "Алексей", quantity }],
    ...(image
      ? { image: { src: asset + image, srcSet: `${asset + image} 800w`, original: { src: asset + image } } }
      : { image: null }),
  };
}
const cro = (q: number) => product("cro", "Круассан", "классический", q, photo.cro),
  milk = (q: number) => product("milk", "Молоко", "1 л", q, photo.milk),
  curd = (q: number) => product("curd", "Творог", "5%, 400 г", q, photo.curd);
export const homeWork: SellerWorkday = {
  rev: 7,
  version: "visual",
  day: homeDay,
  timeZone: "Asia/Ho_Chi_Minh",
  count: 8,
  totalMinor: 1091000,
  currency: "VND",
  debtMinor: 240000,
  stages: { placed: 3, accepted: 2, ready: 1, handed: 1 },
  actions: { accept: 3, receipt: 1, payment: 0, overdue: 1 },
  refund: { count: 1, totalMinor: 540000, detailsReadyCount: 1, detailsNeededCount: 0, cashCount: 0 },
};
export const homePacking: SellerPackingList = {
  rev: 7,
  day: homeDay,
  today: homeDay,
  timeZone: "Asia/Ho_Chi_Minh",
  hasTimes: true,
  todayOrderCount: 7,
  windows: [
    { id: "10:00-12:00", passed: true, count: 1, rows: [cro(4), curd(2)] },
    {
      id: "14:00-16:00",
      passed: false,
      count: 2,
      rows: [
        cro(12),
        milk(3),
        product("straw", "Клубника", "500 г", 2),
        product("cro-2", "Круассан", "миндальный", 2),
        curd(1),
      ],
    },
    {
      id: "16:00-18:00",
      passed: false,
      count: 2,
      rows: [
        product("berry", "Голубика", "125 г", 2),
        product("cuc", "Огурцы", "500 г", 1),
        product("tomato", "Томаты", "1 кг", 2),
      ],
    },
    { id: "18:00-20:00", passed: false, count: 1, rows: [product("pan", "Драники", "200 г", 4), milk(1)] },
    { id: "", passed: false, count: 1, rows: [curd(1)] },
  ],
  past: {
    count: 2,
    rows: [
      {
        number: 1038,
        name: "Ирина К.",
        day: "2026-12-07",
        method: "delivery",
        window: "14:00-16:00",
        rows: [milk(1), curd(1)].map((row) => ({
          ...row,
          orders: [{ number: 1038, name: "Ирина К.", quantity: row.quantity, window: "14:00-16:00" }],
        })),
      },
      {
        number: 1041,
        name: "Олег",
        day: "2026-12-08",
        method: "pickup",
        window: "18:00",
        rows: [product("pan", "Драники", "200 г", 2)].map((row) => ({
          ...row,
          orders: [{ number: 1041, name: "Олег", quantity: row.quantity, window: "18:00" }],
        })),
      },
    ],
  },
};
export const homePermissions = ["orders", "assembly", "payments", "chat", "products", "shop_settings", "publish"];
export function homeShop(permissions = homePermissions) {
  return {
    id: "home-test",
    slug: "teply-hleb",
    name: "Тёплый хлеб",
    status: "active",
    role: "employee",
    teamRole: "manager",
    permissions,
    timeZone: "Asia/Ho_Chi_Minh",
    storefrontUrl: "https://teply-hleb.korzina.app",
  };
}
export const homePause = {
  revision: 3,
  canWrite: true,
  adminPaused: false,
  timeZone: "Asia/Ho_Chi_Minh",
  methods: [
    { method: "delivery", pause: null },
    { method: "pickup", pause: null },
  ],
};
export const homeSales = {
  currency: "VND",
  period: { from: "2026-12-03", to: homeDay },
  revenueMinor: 6840000,
  incomplete: false,
};
export const homeDays = {
  currency: "VND",
  rows: [0, 780000, 540000, 1210000, 1000000, 1460000, 1850000].map((revenueMinor, i) => ({
    from: `2026-12-0${i + 3}`,
    to: `2026-12-0${i + 3}`,
    revenueMinor,
    orderCount: 1,
    positiveOrders: 1,
    averageMinor: revenueMinor,
    incomplete: false,
  })),
};
