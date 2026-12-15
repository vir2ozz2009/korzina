import "./configure-validation";
import { dispatch, effects, missing } from "./adapter";
import { installBrowserGuards } from "./browser-guards";
import { installResourceGuards } from "./resources";
import { exampleStore } from "./storage";

export async function installShowcase() {
  // No ordinary bootstrap/provider module has executed at this point.
  const store = exampleStore();
  window.fetch = (input, init) => dispatch(store, input, init);
  Object.defineProperty(window, "showcaseEffects", { value: effects });
  installBrowserGuards();
  installResourceGuards();
  window.addEventListener("showcase:notice", () =>
    effects.push({ kind: "action", target: "excluded integration", outcome: "refused" }),
  );
  if (window.indexedDB) window.indexedDB.open = (name) => missing("storage", `indexedDB:${name}`);
  if (window.caches) window.caches.open = (name) => Promise.reject(missing("storage", `cache:${name}`));
  if (navigator.locks) {
    const request = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = ((name: string, ...args: unknown[]) => {
      if (name !== "korzina:showcase:seller:write") missing("channel", name);
      return Reflect.apply(request, navigator.locks, [name, ...args]);
    }) as typeof navigator.locks.request;
  }
  for (const name of [
    "WebSocket",
    "EventSource",
    "Worker",
    "SharedWorker",
    "BroadcastChannel",
    "Notification",
  ] as const) {
    Object.defineProperty(window, name, {
      configurable: true,
      value: class {
        constructor(target: unknown) {
          missing(name, String(target));
        }
        static requestPermission() {
          return Promise.reject(missing(name, "requestPermission"));
        }
      },
    });
  }
  XMLHttpRequest.prototype.open = (_method, url) => {
    missing("xhr", String(url));
  };
  navigator.sendBeacon = (url) => missing("beacon", String(url));
  HTMLFormElement.prototype.submit = () => missing("form", "submit");
  HTMLFormElement.prototype.requestSubmit = () => missing("form", "requestSubmit");
  document.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
    },
    true,
  );
  if (navigator.serviceWorker)
    navigator.serviceWorker.register = () => Promise.reject(missing("worker", "serviceWorker"));
  document.addEventListener("securitypolicyviolation", (event) => {
    effects.push({ kind: "csp", target: event.blockedURI, outcome: "missing" });
  });
}
