import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { seed } from "./seed";
import { ExampleStore, exampleKey, restarted, storageError, upgradeError } from "./storage";

const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => {
    values.set(key, value);
  },
};
beforeEach(() => {
  values.clear();
  vi.stubGlobal("navigator", {
    locks: { request: (_name: string, operation: () => unknown) => Promise.resolve().then(operation) },
  });
});
it("constant trial survives reload/day/profile reopening; reset is scoped and blocks stale/delayed commits", async () => {
  const first = new ExampleStore(storage);
  const a = first.read();
  values.set("ordinary-cart", "keep");
  await first.command(a.generation, (v) => {
    v.products[0].variants[0].priceMinor = 13500;
    v.products[0].variants[0].stock = 7;
  });
  const tab = new ExampleStore(storage);
  const b = tab.read();
  expect(b.products[0].variants[0].priceMinor).toBe(13500);
  expect(b.orders[0].totalMinor).toBe(24000);
  vi.spyOn(Date, "now").mockReturnValue(a.startedAt + 86400000);
  expect(new ExampleStore(storage).read().startedAt).toBe(a.startedAt);
  const snapshot = await first.reset();
  await expect(
    tab.command(b.generation, (v) => {
      v.products[0].name = "stale";
    }),
  ).rejects.toThrow(restarted);
  expect(tab.read().generation).toBe(snapshot.generation);
  expect(values.get("ordinary-cart")).toBe("keep");
  expect(first.read().products[0].variants[0].priceMinor).toBe(12000);
  vi.restoreAllMocks();
});
it("last saved command wins without entity revisions; write/reset failure never confirms or loses saved data", async () => {
  const first = new ExampleStore(storage),
    second = new ExampleStore(storage);
  const { generation } = first.read();
  second.read();
  await first.command(generation, (v) => {
    v.products[0].variants[0].priceMinor = 15000;
  });
  await second.command(generation, (v) => {
    v.products[0].variants[0].priceMinor = 16000;
  });
  expect(first.read().products[0].variants[0].priceMinor).toBe(16000);
  const previous = values.get(exampleKey);
  const failing = new ExampleStore({
    ...storage,
    setItem: () => {
      throw Error("quota");
    },
  });
  failing.read();
  await expect(
    failing.command(generation, (v) => {
      v.products[0].variants[0].priceMinor = 17000;
    }),
  ).rejects.toThrow(storageError);
  await expect(failing.reset()).rejects.toThrow(storageError);
  expect(values.get(exampleKey)).toBe(previous);
});
it("corrupt/old examples replace as a whole; old clients cannot downgrade a newer format", async () => {
  const store = new ExampleStore(storage);
  const first = store.read();
  values.set(exampleKey, "broken");
  expect(store.read().generation).not.toBe(first.generation);
  values.set(exampleKey, JSON.stringify({ ...first, format: 4 }));
  expect(() => store.read()).toThrow(upgradeError);
  await expect(store.command(first.generation, () => undefined)).rejects.toThrow(upgradeError);
  expect(JSON.parse(values.get(exampleKey) ?? "").format).toBe(4);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("enriches the previous format once, preserving edits and history, and never partially migrates on quota failure", () => {
  const startedAt = Date.UTC(2026, 11, 15, 7);
  const legacy = { ...seed(startedAt, 1), format: 1, generation: crypto.randomUUID(), startedAt };
  legacy.products[0].variants[0].priceMinor = 13500;
  legacy.products[0].variants[0].stock = 7;
  legacy.orders[0].stage = "accepted";
  legacy.orders[0].events.push({
    id: 2,
    actor: "Продавец",
    event: "order.accept",
    createdAt: startedAt + 100,
    reason: null,
    details: null,
  });
  legacy.offers[1].status = "active";
  const raw = JSON.stringify(legacy);
  values.set(exampleKey, raw);
  const failing = new ExampleStore({
    ...storage,
    setItem: () => {
      throw Error("quota");
    },
  });
  expect(() => failing.read()).toThrow(storageError);
  expect(values.get(exampleKey)).toBe(raw);
  const upgraded = new ExampleStore(storage).read();
  expect(upgraded.format).toBe(3);
  expect(upgraded.generation).not.toBe(legacy.generation);
  expect(upgraded.startedAt).toBe(startedAt);
  expect(upgraded.products).toEqual(legacy.products);
  expect(upgraded.offers).toEqual(legacy.offers);
  expect(upgraded.orders).toHaveLength(8);
  for (const [i, order] of legacy.orders.entries()) {
    expect(upgraded.orders[i]).toEqual({
      ...order,
      receiving: seed(startedAt).orders[i].receiving,
      fulfillment: seed(startedAt).orders[i].fulfillment,
      readyForPickup: seed(startedAt).orders[i].receiving.mode === "pickup" && order.readyForPickup,
      time: { ...order.time, slotId: upgraded.orders[i].time?.slotId },
    });
  }
  const saved = values.get(exampleKey);
  expect(new ExampleStore(storage).read()).toEqual(upgraded);
  expect(values.get(exampleKey)).toBe(saved);
});

it("adds delivery examples to format 2 without losing the trial, orders or saved edits", () => {
  const startedAt = Date.UTC(2026, 11, 15, 7);
  const legacy = { ...seed(startedAt, 2), format: 2, generation: crypto.randomUUID(), startedAt };
  legacy.products[0].variants[0].priceMinor = 13700;
  legacy.products[0].variants[0].stock = 8;
  legacy.orders[1].stage = "ready";
  legacy.orders[1].packed = ["milk-line"];
  legacy.orders[1].revision = 3;
  legacy.orders[1].readyForPickup = true;
  legacy.orders[1].events.push({
    id: 2,
    actor: "Продавец",
    event: "order.markReady",
    createdAt: startedAt + 100,
    reason: null,
    details: null,
  });
  legacy.offers[1].status = "active";
  const raw = JSON.stringify(legacy);
  values.set(exampleKey, raw);
  const failing = new ExampleStore({
    ...storage,
    setItem: () => {
      throw Error("quota");
    },
  });
  expect(() => failing.read()).toThrow(storageError);
  expect(values.get(exampleKey)).toBe(raw);
  const upgraded = new ExampleStore(storage).read();
  expect(upgraded.format).toBe(3);
  expect(upgraded.startedAt).toBe(startedAt);
  expect(upgraded.generation).not.toBe(legacy.generation);
  expect(upgraded.products).toEqual(legacy.products);
  expect(upgraded.offers).toEqual(legacy.offers);
  expect(upgraded.orders).toHaveLength(8);
  for (const [i, order] of upgraded.orders.entries()) {
    const delivery = [102, 103, 108].includes(order.number);
    expect(order).toEqual({
      ...legacy.orders[i],
      receiving: seed(startedAt).orders[i].receiving,
      fulfillment: seed(startedAt).orders[i].fulfillment,
      readyForPickup: !delivery && legacy.orders[i].readyForPickup,
    });
  }
  const saved = values.get(exampleKey);
  expect(new ExampleStore(storage).read()).toEqual(upgraded);
  expect(values.get(exampleKey)).toBe(saved);
});
