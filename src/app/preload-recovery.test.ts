import { afterEach, expect, it, vi } from "vitest";
import { installPreloadRecovery } from "./preload-recovery";

afterEach(() => vi.unstubAllGlobals());
it("reloads once across documents, retaining session state and making no requests", () => {
  const values = new Map([
    ["cart", "saved-cart"],
    ["session", "buyer"],
  ]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const reload = vi.fn();
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  function document() {
    const target = Object.assign(new EventTarget(), { sessionStorage: storage, location: { reload } });
    vi.stubGlobal("window", target);
    installPreloadRecovery();
    return target;
  }
  const first = new Event("vite:preloadError", { cancelable: true });
  document().dispatchEvent(first);
  expect(first.defaultPrevented).toBe(true);
  expect(reload).toHaveBeenCalledOnce();
  const second = new Event("vite:preloadError", { cancelable: true });
  document().dispatchEvent(second);
  expect(second.defaultPrevented).toBe(false);
  expect(reload).toHaveBeenCalledOnce();
  expect(values.get("cart")).toBe("saved-cart");
  expect(values.get("session")).toBe("buyer");
  expect(fetcher).not.toHaveBeenCalled();
});
it("does not enter a reload loop when sessionStorage is unavailable", () => {
  const reload = vi.fn();
  const target = Object.assign(new EventTarget(), { location: { reload } });
  Object.defineProperty(target, "sessionStorage", {
    get() {
      throw new Error("blocked");
    },
  });
  vi.stubGlobal("window", target);
  installPreloadRecovery();
  expect(() => target.dispatchEvent(new Event("vite:preloadError"))).not.toThrow();
  expect(reload).not.toHaveBeenCalled();
});
