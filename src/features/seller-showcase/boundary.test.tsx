import { expect, it, vi } from "vitest";
import { assertNoMissing, effects } from "./adapter";
import { installShowcase } from "./runtime";

it("K12 guards network, resources and browser integrations before send; ordinary storage remains untouched", async () => {
  const nativeStorage = window.localStorage;
  nativeStorage.setItem("ordinary-cart", "keep");
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  const descriptors = new Map(
    [
      "localStorage",
      "sessionStorage",
      "WebSocket",
      "EventSource",
      "Worker",
      "SharedWorker",
      "BroadcastChannel",
      "Notification",
      "showcaseEffects",
    ].map((key) => [key, Object.getOwnPropertyDescriptor(window, key)]),
  );
  // This isolated browser module contains the entire hostile-effect experiment.
  await installShowcase();
  effects.length = 0;
  for (const [index, attempt] of [
    () => new WebSocket("wss://demo.korzina.app/api/seller/orders/live"),
    () => new EventSource("/api/seller/orders/live"),
    () => new Worker("/assets/unknown.js"),
    () => new BroadcastChannel("korzina:orders:real:owner"),
    () => new Notification("real"),
    () => navigator.sendBeacon("/api/seller/orders", "data"),
    () => new XMLHttpRequest().open("GET", "/api/shop"),
    () => document.createElement("form").submit(),
    () => {
      document.createElement("img").src = "/api/seller/orders?token=secret";
    },
    () => {
      document.createElement("img").src = "/assets/catalog/milk-17d18e5d1f46-400.webp?token=secret";
    },
    () => {
      document.createElement("script").src = "https://other.example/remote.js";
    },
    () => localStorage.getItem("ordinary-cart"),

    () => sessionStorage.clear(),
    () => document.cookie,
  ].entries()) {
    const before = effects.filter((e) => e.outcome === "missing").length;
    expect(attempt, `attempt ${index}`).toThrow();
    expect(effects.filter((e) => e.outcome === "missing").length).toBe(before + 1);
    expect(() => assertNoMissing()).toThrow();
  }
  await fetch("/api/seller/unknown-new-read");
  await fetch("/api/seller/unknown-new-write", { method: "POST", body: "{}" });
  expect(network).not.toHaveBeenCalled();
  for (const [key, descriptor] of descriptors) {
    if (descriptor) Object.defineProperty(window, key, descriptor);
  }
  vi.unstubAllGlobals();
});
