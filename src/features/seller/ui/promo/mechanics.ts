import {
  BadgePercent,
  CalendarDays,
  Star as FavoriteMark,
  Gift,
  HeartHandshake,
  Package,
  Percent,
  ShoppingBasket,
  Tag,
  Ticket,
  Truck,
  UserPlus,
  Users,
} from "lucide-react";
import type { PromoOffer, PromoTerms } from "../../../../shared/contracts/promo";
import { CashbackMark } from "../../../cashback";
export const mechanics = {
  first: {
    name: "Скидка на первый заказ",
    benefit: "Скидка на первую покупку",
    icon: Percent,
    value: 10,
    unit: "%",
    popular: true,
    condition: "Для тех, кто ещё не заказывал. Один раз.",
  },
  friends: {
    name: "Бонусы за друзей",
    benefit: "Скидка другу и тому, кто пригласил",
    icon: Users,
    value: 300,
    unit: "₽",
    condition: "Награда после первой покупки друга.",
  },
  newcode: {
    name: "Промокод для новых",
    benefit: "Скидка по коду на первый заказ",
    icon: Ticket,
    multi: true,
  },
  cashback: {
    name: "Кэшбэк",
    benefit: "Часть покупки вернётся кэшбэком",
    icon: CashbackMark,
    value: 3,
    unit: "%",
    popular: true,
    condition: "Списание — до 30% стоимости товаров",
  },
  regular: {
    name: "Регулярные заказы",
    benefit: "Скидка на заказы по расписанию",
    icon: CalendarDays,
    value: 5,
    unit: "%",
    condition: "Напомним перед следующим заказом",
  },
  favorite: {
    name: "Любимый товар",
    benefit: "Покупатель выбирает сам",
    icon: FavoriteMark,
    value: 15,
    unit: "%",
    condition: "Все товары · сразу · без срока. Менять раз в 7 дней",
  },
  next: {
    name: "Скидка на следующий заказ",
    benefit: "На второй заказ",
    icon: Percent,
    multi: true,
  },
  personal: {
    name: "Личное предложение",
    benefit: "Одному покупателю",
    icon: BadgePercent,
    multi: true,
  },
  delivery: {
    name: "Бесплатная доставка от суммы",
    benefit: "От суммы заказа",
    icon: Truck,
    value: 1500,
    unit: "₽",
    popular: true,
    condition: "Все товары · без срока",
  },
  amount: {
    name: "Скидка от суммы",
    benefit: "Скидка при покупке от суммы",
    icon: Percent,
    multi: true,
  },
  gift: {
    name: "2+1",
    benefit: "Товар в подарок",
    icon: Gift,
    multi: true,
  },
  combo: {
    name: "Комбо-набор",
    benefit: "Товары по цене набора",
    icon: Package,
    multi: true,
  },
  code: {
    name: "Промокод",
    benefit: "Скидка по введённому коду",
    icon: Ticket,
    multi: true,
  },
  price: {
    name: "Цена по акции на товар",
    benefit: "Сниженная цена выбранного товара",
    icon: Tag,
    multi: true,
  },
} as const;
export type Key = keyof typeof mechanics;
export const groups = [
  {
    name: "Привлечь новых покупателей",
    sub: "Чтобы попробовали ваш магазин",
    icon: UserPlus,
    keys: ["first", "friends", "newcode"] as Key[],
  },
  {
    name: "Вернуть покупателей",
    sub: "Чтобы заказывали снова",
    icon: HeartHandshake,
    keys: ["cashback", "regular", "favorite", "next", "personal"] as Key[],
  },
  {
    name: "Увеличить средний чек",
    sub: "Чтобы брали больше за раз",
    icon: ShoppingBasket,
    keys: ["delivery", "amount", "gift", "combo"] as Key[],
  },
  {
    name: "Промокоды и цены по акции",
    sub: "Для праздников и рассылок",
    icon: Ticket,
    keys: ["code", "price"] as Key[],
  },
];

export const allKeys: Key[] = [
  "code",
  "newcode",
  "price",
  "first",
  "friends",
  "cashback",
  "regular",
  "favorite",
  "next",
  "personal",
  "delivery",
  "amount",
  "gift",
  "combo",
];
const programKeys = ["cashback", "favorite", "regular", "friends"] as const;
export type ProgramKey = (typeof programKeys)[number];
export function classify(t: PromoTerms): Key {
  if (t.kind === "automatic" && t.delivery) return "delivery";
  if (t.group?.type === "gift") return "gift";
  if (t.group?.type === "bundle") return "combo";
  if (t.kind === "code") return t.purchase?.mode === "exact" && t.purchase.number === 1 ? "newcode" : "code";
  if (t.purchase?.mode === "exact" && t.purchase.number === 1) return "first";
  if (t.purchase) return "next";
  return "amount";
}
export const enabledOffer = (o: PromoOffer) => o.status === "active" || o.status === "scheduled";
export function candidates(offers: PromoOffer[], key: Key) {
  return offers.filter(
    (o) =>
      !o.personalListing &&
      classify(o.terms) === key &&
      (key === "delivery" || ["active", "scheduled", "draft"].includes(o.status)),
  );
}
export function preset(key: Key, currency: string): Partial<PromoTerms> {
  const base = {
    name: mechanics[key].name,
    discount: { type: "percent" as const, value: 1000 },
    publicInCart: !["code", "newcode"].includes(key),
  };
  if (key === "first" || key === "newcode") return { ...base, confirmed: true, purchase: { mode: "exact", number: 1 } };
  if (key === "next") return { ...base, confirmed: true, purchase: { mode: "exact", number: 2 } };
  if (key === "delivery")
    return { ...base, delivery: true, minimumMinor: currency === "RUB" ? 150000 : 0, publicInCart: undefined };
  if (key === "amount") return { ...base, minimumMinor: currency === "RUB" ? 100000 : 0 };
  if (key === "gift")
    return { ...base, group: { type: "gift", buy: 2, gift: 1 }, scope: { type: "products", ids: [] } };
  if (key === "combo")
    return { ...base, group: { type: "bundle", components: [], priceMinor: currency === "RUB" ? 49900 : 0, limit: 1 } };
  return base;
}
