import { cartTotals } from "../../shared/cart-totals";
import { type PromoOffer, promoCommand, promoExampleInput } from "../../shared/contracts/promo";
import { calendarDate, shopDateTime } from "../../shared/datetime";
import { HttpError } from "../../shared/http-error";
import { calculatePromo } from "../../shared/promo/calculate";
import { validatedPromo } from "../../shared/promo/validate";
import { unavailable } from "./adapter";
import { zone } from "./seed";
import type { Example, ExampleStore } from "./storage";

function catalog(value: Example) {
  return {
    variants: value.products.flatMap((p) => p.variants.map((v) => ({ ...v, productId: p.id, productName: p.name }))),
    categories: [],
  };
}
export async function promotion(store: ExampleStore, value: Example, url: URL, method: string, body: unknown) {
  const path = url.pathname.slice("/api/seller/promotions".length);
  const offers = value.offers.map(effectiveOffer);
  if (method === "GET") {
    if (!path || path === "/")
      return {
        offers: offers.filter((o) => !url.searchParams.get("status") || url.searchParams.get("status") === o.status),
        prices: [],
        currency: "RUB",
        timeZone: zone,
        nextOffset: null,
      };
    if (path === "/catalog") return catalog(value);
    if (path === "/delivery-policy") return { offer: offers.find((o) => o.terms.delivery) ?? null };
    if (/^\/[^/]+\/report$/u.test(path))
      return {
        orderCount: 0,
        customers: 0,
        guestOrders: 0,
        deliveryMinor: 0,
        thresholdCount: 0,
        thresholdAverage: null,
        purchaseStats: [],
        itemsMinor: 0,
        savingsMinor: 0,
        orders: [],
        nextOffset: null,
      };
    if (/^\/[^/]+$/u.test(path))
      return {
        ...(offers.find((o) => o.id === path.slice(1)) ?? unavailable()),
        currency: "RUB",
        timeZone: zone,
      };
    return undefined;
  }
  if (method !== "POST") return undefined;
  if (path === "/example") return preview(value, body);
  if (path && !/^\/[^/]+$/u.test(path)) return undefined;
  const parsed = promoCommand.safeParse(body);
  if (!parsed.success) throw new HttpError(400, "Проверьте поля", "VALIDATION");
  const input = parsed.data;
  return store.command(value.generation, (current) => {
    let offer = current.offers.find((o) => o.id === path.slice(1));
    if (path && !offer) return unavailable();
    if (!["draft", "publish", "enable", "disable"].includes(input.action)) return unavailable();
    const terms = input.terms ? validatedPromo(input.terms) : offer?.terms;
    if (!terms) throw new HttpError(400, "Проверьте название, код, скидку, товары и срок.", "VALIDATION");
    const ids = new Set(current.products.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)]));
    if (
      (terms.scope.type !== "all" && terms.scope.ids.some((id) => !ids.has(id))) ||
      (terms.group?.type === "bundle" && terms.group.components.some((c) => !ids.has(c.variantId)))
    )
      return unavailable();
    if (!offer) {
      offer = { id: crypto.randomUUID(), revision: 0, terms, status: "draft", used: 0, orders: 0, savingsMinor: 0 };
      current.offers.push(offer);
    }
    offer.terms = terms;
    offer.revision += 1;
    const today = shopDateTime(Date.now(), zone).date;
    offer.status =
      input.action === "draft"
        ? "draft"
        : input.action === "disable"
          ? "disabled"
          : terms.fromDate && terms.fromDate > today
            ? "scheduled"
            : terms.throughDate && terms.throughDate < today
              ? "ended"
              : "active";
    return offer;
  });
}
function preview(value: Example, body: unknown) {
  const input = promoExampleInput.safeParse(body);
  if (!input.success || !validatedPromo(input.data.terms)) throw new HttpError(400, "Проверьте поля", "VALIDATION");
  const v = input.data;
  const selected = v.automatic
    ? value.products.flatMap((p) => p.variants.map((x) => ({ variantId: x.id, quantity: 2 })))
    : v.lines;
  const lines = selected.flatMap((l) =>
    value.products.flatMap((p) =>
      p.variants
        .filter((x) => x.id === l.variantId)
        .map((x) => ({
          variantId: x.id,
          productId: p.id,
          categoryId: p.categoryId,
          name: p.name,
          unit: x.name,
          quantity: l.quantity,
          priceMinor: x.priceMinor,
          oldPriceMinor: null,
          stock: x.stock,
          available: x.stock !== 0,
          image: p.photos[0]?.image ?? null,
        })),
    ),
  );
  const components = new Map(
    value.products.flatMap((p) =>
      p.variants.map(
        (x) =>
          [
            x.id,
            {
              variantId: x.id,
              productId: p.id,
              categoryId: p.categoryId,
              name: p.name,
              unit: x.name,
              stock: x.stock,
              priceMinor: x.priceMinor,
            },
          ] as const,
      ),
    ),
  );
  const confirmed = v.automatic ? true : v.confirmed;
  const completed = v.automatic ? (v.terms.purchase?.number ?? 1) - 1 : v.completed;
  const cart = calculatePromo(
    { revision: 0, currency: "RUB", ...cartTotals(lines) },
    [{ id: "example", revision: 0, terms: v.terms, status: "active", used: 0, personalUsed: 0 }],
    { confirmed, completed, exactUsed: false },
    (terms) => terms.name,
    v.enteredCode ?? undefined,
    components,
  );
  return {
    ...cart,
    exampleProblem: v.terms.delivery ? "Доставка не настроена. Откройте настройки получения." : null,
    receiving: { mode: "pickup" },
    availability: { mode: "pickup", available: true, pickup: { address: "Учебный магазин", hours: "09:00–21:00" } },
    confirmed,
    completed,
    publicOffers: [],
    timeZone: zone,
    fulfillment: {
      pickup: { address: "Учебный магазин", hours: "09:00–21:00" },
      delivery: false,
      unavailable: {},
      acceptingOrders: true,
    },
    method: "pickup",
    deliveryMinor: 0,
    payableMinor: cart.totalMinor,
  };
}
export function statistics(value: Example, path: string) {
  const to = shopDateTime(value.startedAt, zone).date,
    from = calendarDate(to, -6);
  if (path === "/api/seller/statistics/summary")
    return { period: { from, to }, currency: "RUB", revenueMinor: 24000, incomplete: false };
  if (path === "/api/seller/statistics/days")
    return {
      currency: "RUB",
      rows: Array.from({ length: 7 }, (_, i) => ({
        from: calendarDate(from, i),
        to: calendarDate(from, i),
        revenueMinor: i === 6 ? 24000 : 0,
        orderCount: i === 6 ? 1 : 0,
        positiveOrders: i === 6 ? 1 : 0,
        averageMinor: i === 6 ? 24000 : 0,
        incomplete: false,
      })),
    };
}

function effectiveOffer(offer: PromoOffer): PromoOffer {
  if (!["active", "scheduled"].includes(offer.status)) return offer;
  const today = shopDateTime(Date.now(), zone).date;
  const status =
    offer.terms.throughDate && offer.terms.throughDate < today
      ? "ended"
      : offer.terms.fromDate && offer.terms.fromDate > today
        ? "scheduled"
        : "active";
  return { ...offer, status };
}
