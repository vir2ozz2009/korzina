import { sellerOrdersQuery } from "../../shared/contracts/seller-order";
import { HttpError } from "../../shared/http-error";
import { showcaseUnavailable } from "../../shared/showcase";
import { productList, saveProduct } from "./catalog";
import { orderList, packing, transition, workday } from "./orders";
import { promotion, statistics } from "./promotions";
import { zone } from "./seed";
import { type Example, type ExampleStore, restarted } from "./storage";
export const shop = {
  id: "showcase-example",
  slug: "showcase-example",
  name: "Продуктовая лавка",
  status: "active",
  role: "owner",
  teamRole: "owner",
  timeZone: zone,
  currency: "RUB",
  promotions: true,
  storefrontUrl: "/showcase/seller",
  permissions: ["orders", "assembly", "products", "payments", "publish", "shop_settings"],
};
export type Effect = { kind: string; target: string; outcome: "local" | "refused" | "missing" };
export const effects: Effect[] = [];
export function missing(kind: string, target: string): never {
  effects.push({ kind, target, outcome: "missing" });
  throw new HttpError(400, showcaseUnavailable, "VALIDATION");
}
export function assertNoMissing(log = effects) {
  if (log.some((e) => e.outcome === "missing"))
    throw new Error(`Пропущенная учебная подмена: ${JSON.stringify(log.filter((e) => e.outcome === "missing"))}`);
}
// Explicit routes only. Unknown operations never receive an empty/success response.
export function read(value: Example, path: string, query: URLSearchParams): unknown | undefined {
  if (path === "/api/seller/cabinet")
    return { telegramId: `showcase-${value.generation}`, shops: [shop], current: shop };
  if (path === "/api/seller/orders") {
    const parsed = sellerOrdersQuery.safeParse(Object.fromEntries(query));
    if (!parsed.success) throw new HttpError(400, "Проверьте фильтры", "VALIDATION");
    return orderList(value, parsed.data);
  }
  if (path === "/api/seller/orders/badge")
    return { rev: workday(value).rev, count: value.orders.filter((o) => o.stage === "placed").length };
  if (path === "/api/seller/orders/workday") return workday(value);
  if (path === "/api/seller/orders/calendar") {
    const today = workday(value).day;
    const month = query.get("month") ?? today.slice(0, 7);
    const counts: Record<string, number> = {};
    for (const order of value.orders) {
      const day = order.time?.date;
      if (day?.startsWith(month) && !["completed", "cancelled"].includes(order.stage))
        counts[day] = (counts[day] ?? 0) + 1;
    }
    return { rev: workday(value).rev, version: workday(value).version, month, today, counts };
  }
  if (path === "/api/seller/orders/packing") return packing(value, query.get("day") ?? undefined);
  const order = path.match(/^\/api\/seller\/orders\/(\d+)$/u);
  if (order) return value.orders.find((o) => o.number === Number(order[1])) ?? unavailable();
  if (path === "/api/seller/catalog/access") return { currency: "RUB", canWrite: true };
  if (path === "/api/seller/catalog/products") return productList(value.products, query);
  const product = path.match(/^\/api\/seller\/catalog\/products\/([^/]+)$/u);
  if (product) return value.products.find((p) => p.id === product[1]) ?? unavailable();
  if (/^\/api\/seller\/catalog\/groups\/(categories|brands)$/u.test(path)) return { groups: [], revision: 0 };
  if (path === "/api/seller/catalog/stock-summary")
    return {
      version: 0,
      lowStockCount: value.products.filter((p) =>
        p.variants.some((v) => v.stock !== null && v.stock > 0 && v.stock <= 10),
      ).length,
      outOfStockCount: value.products.filter((p) => p.variants.every((v) => v.stock === 0)).length,
    };
  if (path === "/api/seller/team/bot") return { reconnect: null };
  if (path === "/api/seller/receiving/pause")
    return {
      revision: 0,
      canWrite: false,
      timeZone: zone,
      adminPaused: false,
      methods: [{ method: "pickup", pause: null }],
      acceptingOrders: true,
    };
  return statistics(value, path);
}
export function unavailable(): never {
  throw new HttpError(400, showcaseUnavailable, "VALIDATION");
}
export function write(value: Example, path: string, body: unknown) {
  const order = path.match(/^\/api\/seller\/orders\/(\d+)\/transition$/u);
  if (order) return transition(value.orders.find((o) => o.number === Number(order[1])) ?? unavailable(), body);
  const product = path.match(/^\/api\/seller\/catalog\/products\/([^/]+)$/u);
  if (product) return saveProduct(value.products.find((p) => p.id === product[1]) ?? unavailable(), body);
  return undefined;
}
export async function dispatch(
  store: ExampleStore,
  input: RequestInfo | URL,
  init?: RequestInit,
  resolveRead = read,
  resolveWrite = write,
  resolvePromo = promotion,
): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  const target = `${method} ${url.pathname}`;
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const route = location.pathname;
  const expectedGeneration = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get(
    "X-Showcase-Generation",
  );
  try {
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return missing("fetch", target);
    if (excluded(url.pathname, method)) {
      effects.push({ kind: "fetch", target, outcome: "refused" });
      return unavailable();
    }
    signal?.throwIfAborted();
    if (
      method !== "GET" &&
      !/^\/api\/seller\/(?:orders\/\d+\/transition|catalog\/products\/[^/]+|promotions(?:\/[^/]+)?)$/u.test(
        url.pathname,
      )
    )
      return missing("fetch", target);
    const enteredGeneration = store.generation;
    const value = await store.open();
    signal?.throwIfAborted();
    const generation =
      method !== "GET" && !url.pathname.endsWith("/example")
        ? expectedGeneration
        : (enteredGeneration ?? value.generation);
    if (generation !== value.generation) throw new Error(restarted);
    const body = method === "GET" ? undefined : JSON.parse(String(init?.body ?? "null"));
    let result: unknown;
    if (method === "GET") result = resolveRead(value, url.pathname, url.searchParams);
    else if (method === "POST" && !url.pathname.startsWith("/api/seller/promotions"))
      result = await store.command(generation, (v) => {
        signal?.throwIfAborted();
        return resolveWrite(v, url.pathname, body) ?? missing("fetch", target);
      });
    if (url.pathname.startsWith("/api/seller/promotions")) result = await resolvePromo(store, value, url, method, body);
    if (result === undefined) return missing("fetch", target);
    signal?.throwIfAborted();
    if (store.read().generation !== generation) throw new Error(restarted);
    effects.push({ kind: "fetch", target, outcome: "local" });
    return Response.json(result);
  } catch (error) {
    if (signal?.aborted) {
      effects.push({ kind: "fetch", target, outcome: "local" });
      throw error;
    }
    effects.push({ kind: "fetch", target, outcome: "refused" });
    const message = error instanceof Error ? error.message : "Не удалось открыть пример";
    if (method === "GET" && message === showcaseUnavailable && location.pathname === route)
      window.dispatchEvent(new CustomEvent("showcase:unavailable", { detail: route }));
    if (message === restarted) window.dispatchEvent(new Event("focus"));
    return Response.json(
      { error: { message, code: error instanceof HttpError ? error.code : "VALIDATION" } },
      { status: error instanceof HttpError ? error.status : 400 },
    );
  }
}

function excluded(path: string, method: string) {
  return (
    /^\/api\/(?:media(?:\/|$)|seller\/(?:cashback|favorite-product|regular-orders|referrals|broadcasts|personal-offers|customers|money|chat)(?:\/|$))/u.test(
      path,
    ) ||
    /^\/api\/seller\/orders\/\d+\/(?:time|composition(?:\/(?:quote|pick))?|refund-preview|receipts(?:\/[^/]+)?|live-ticket)$/u.test(
      path,
    ) ||
    /^\/api\/seller\/catalog\/products\/[^/]+\/(?:copy|delete)$/u.test(path) ||
    (path === "/api/seller/catalog/products" && method === "POST") ||
    (path === "/api/seller/catalog/bulk" && method === "POST") ||
    (path === "/api/seller/receiving/pause" && method !== "GET")
  );
}
