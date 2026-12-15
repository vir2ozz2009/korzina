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
