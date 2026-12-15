import { refuseShowcaseAction, showcaseUrl } from "../../shared/showcase";
import { effects, missing } from "./adapter";
import { exampleStore } from "./storage";
export function installBrowserGuards() {
  window.open = (target) => {
    effects.push({ kind: "navigation", target: String(target), outcome: "refused" });
    refuseShowcaseAction();
    return null;
  };
  document.addEventListener(
    "click",
    (event) => {
      const a = event.target instanceof Element ? event.target.closest("a") : null;
      if (!a) return;
      const href = a.getAttribute("href") ?? "";
      if (href === "https://t.me/vir2ozz" && event.isTrusted) {
        effects.push({ kind: "navigation", target: href, outcome: "local" });
        return;
      }
      if (href.startsWith("/") && !href.startsWith("//") && !a.hasAttribute("download")) {
        const target = showcaseUrl(new URL(href, location.origin), true);
        a.setAttribute("href", target.pathname + target.search);
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      effects.push({ kind: "navigation", target: href, outcome: "refused" });
      refuseShowcaseAction();
    },
    true,
  );
  const anchors = new MutationObserver(() => {
    for (const a of document.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("/") && !href.startsWith("//")) {
        const next =
          showcaseUrl(new URL(href, location.origin), true).pathname +
          showcaseUrl(new URL(href, location.origin), true).search;
        if (href !== next) a.setAttribute("href", next);
      }
    }
  });
  anchors.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["href"],
  });
  // Only these existing UI helpers have an intentional isolated local equivalent.
  const keys = ["korzina:promo-command:", "korzina:promo-report:", "korzina:preload-reloaded"];
  for (const method of ["getItem", "setItem", "removeItem"] as const) {
    const original = Storage.prototype[method];
    Object.defineProperty(Storage.prototype, method, {
      configurable: true,
      value(this: Storage, key: string, value?: string) {
        const scoped = key.startsWith("korzina:showcase:")
          ? key
          : keys.some((p) => key.startsWith(p))
            ? `korzina:showcase:${exampleStore().generation ?? "ui"}:${key}`
            : missing("storage", key);
        if (method === "setItem") return (original as Storage["setItem"]).call(this, scoped, value ?? "");
        return (original as Storage["getItem"]).call(this, scoped);
      },
    });
  }
  for (const name of ["localStorage", "sessionStorage"] as const) {
    let native: Storage;
    try {
      native = window[name];
    } catch {
      continue;
    }
    const scopedKeys = () => Object.keys(native).filter((k) => k.startsWith("korzina:showcase:"));
    Object.defineProperty(window, name, {
      configurable: true,
      value: new Proxy(Object.create(null), {
        get(_target, key) {
          if (key === "length") return scopedKeys().length;
          if (key === "key") return (index: number) => scopedKeys()[index] ?? null;
          if (["getItem", "setItem", "removeItem", "clear"].includes(String(key)))
            return native[key as "getItem"].bind(native);
          if (typeof key === "symbol") return undefined;
          return native.getItem(key);
        },
        set(_target, key, value) {
          native.setItem(String(key), String(value));
          return true;
        },
        deleteProperty(_target, key) {
          native.removeItem(String(key));
          return true;
        },
        ownKeys: scopedKeys,
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
      }),
    });
  }
  Storage.prototype.clear = () => missing("storage", "clear");
  Object.defineProperty(document, "cookie", {
    configurable: true,
    get: () => missing("cookie", "read"),
    set: () => missing("cookie", "write"),
  });
  for (const key of ["share", "vibrate"] as const)
    if (key in navigator)
      Object.defineProperty(navigator, key, {
        configurable: true,
        value: () => {
          refuseShowcaseAction();
          return Promise.resolve();
        },
      });
}
