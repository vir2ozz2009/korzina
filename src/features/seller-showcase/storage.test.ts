import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
  values.set(exampleKey, JSON.stringify({ ...first, format: 2 }));
  expect(() => store.read()).toThrow(upgradeError);
  await expect(store.command(first.generation, () => undefined)).rejects.toThrow(upgradeError);
  expect(JSON.parse(values.get(exampleKey) ?? "").format).toBe(2);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
