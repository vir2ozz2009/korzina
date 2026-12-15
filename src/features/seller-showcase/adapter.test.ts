import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { assertNoMissing, dispatch, effects, missing, read, write } from "./adapter";
import { ExampleStore } from "./storage";

let data: string | null = null;
const store = new ExampleStore({
  getItem: () => data,
  setItem: (_key, value) => {
    data = value;
  },
});
beforeEach(() => {
  data = null;
  store.generation = undefined;
  effects.length = 0;
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal(
    "CustomEvent",
    class extends Event {
      detail: unknown;
      constructor(type: string, options: { detail: unknown }) {
        super(type);
        this.detail = options.detail;
      }
    },
  );
  vi.stubGlobal("location", { origin: "https://demo.korzina.app" });
  vi.stubGlobal("navigator", {
    locks: { request: (_name: string, operation: () => unknown) => Promise.resolve().then(operation) },
  });
});
it("K12 negative control fails each omitted read/write/background adapter while sending nothing", async () => {
  expect((await dispatch(store, "/api/seller/orders", undefined, () => undefined)).ok).toBe(false);
  expect(() => assertNoMissing()).toThrow("Пропущенная");
  effects.length = 0;
  expect(
    (
      await dispatch(
        store,
        "/api/seller/orders/101/transition",
        {
          method: "POST",
          headers: { "X-Showcase-Generation": store.read().generation },
          body: JSON.stringify({ action: "accept", expectedRevision: 0 }),
        },
        read,
        () => undefined,
      )
    ).ok,
  ).toBe(false);
  expect(store.read().orders[0].stage).toBe("placed");
  expect(() => assertNoMissing()).toThrow("Пропущенная");
  effects.length = 0;
  expect(() => missing("WebSocket", "/api/seller/orders/live")).toThrow();
  expect(() => assertNoMissing()).toThrow("Пропущенная");
});
it("orders, catalogue, promotions share one persistent example without rewriting history", async () => {
  const call = async (path: string, body?: unknown) => {
    const response = await dispatch(
      store,
      `/api/seller/${path}`,
      body === undefined
        ? undefined
        : { method: "POST", headers: { "X-Showcase-Generation": store.read().generation }, body: JSON.stringify(body) },
    );
    expect(response.ok).toBe(true);
    return response.json() as Promise<{
      id: string;
      stage: string;
      stages: { ready: number };
      variants: { stock: number }[];
      totalMinor: number;
      orders: number;
    }>;
  };
  await call("orders/101/transition", { action: "accept", expectedRevision: 0 });
  await call("orders/101/transition", { action: "setAllPacked", expectedRevision: 0, packed: true });
  await call("orders/101/transition", { action: "markReady", expectedRevision: 0 });
  expect((await call("orders/101")).stage).toBe("ready");
  expect((await call("orders/workday")).stages.ready).toBe(3);
  const product = store.read().products[0];
  const input = {
    ...product,
    photos: product.photos.map((p) => ({ id: p.id })),
    variants: product.variants.map((v) => ({
      id: v.id,
      name: v.name,
      priceMinor: 13500,
      oldPriceMinor: null,
      visible: true,
      stock: 7,
    })),
  };
  for (const key of ["id", "unit", "revision", "salePause"] as const) delete (input as Record<string, unknown>)[key];
  await call("catalog/products/milk", input);
  expect((await call("catalog/products/milk")).variants[0].stock).toBe(7);
  expect((await call("orders/101")).totalMinor).toBe(24000);
  await call("promotions/offer-2", { action: "enable", revision: 0 });
  const terms = store.read().offers[0].terms;
  const created = await call("promotions", { action: "publish", revision: 0, terms: { ...terms, name: "Новая" } });
  expect((await call(`promotions/${created.id}`)).orders).toBe(0);
  expect(
    (await call("promotions/example", { terms, automatic: true, confirmed: true, completed: 0, lines: [] })).totalMinor,
  ).toBeGreaterThan(0);
  assertNoMissing();
});
it("known excluded effects refuse; unknown read/write/URL stays a defect even after a safe response", async () => {
  expect((await dispatch(store, "/api/seller/cashback", { method: "POST", body: "{}" })).ok).toBe(false);
  expect((await dispatch(store, "/api/seller/catalog/products/milk/copy", { method: "POST", body: "{}" })).ok).toBe(
    false,
  );
  assertNoMissing();
  await dispatch(store, "https://other.example/api/x");
  expect(() => assertNoMissing()).toThrow();
  expect(write(store.read(), "/unknown", {})).toBeUndefined();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("a stale form cannot write even after its tab has read the new generation", async () => {
  const old = store.read().generation;
  const next = await store.reset();
  store.read();
  const response = await dispatch(store, "/api/seller/orders/101/transition", {
    method: "POST",
    headers: { "X-Showcase-Generation": old },
    body: JSON.stringify({ action: "accept", expectedRevision: 0 }),
  });
  expect(response.ok).toBe(false);
  expect(store.read().generation).toBe(next.generation);
  expect(store.read().orders[0].stage).toBe("placed");
  assertNoMissing();
});
