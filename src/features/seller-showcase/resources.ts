import { missing } from "./adapter";

const photos = new Set([
  "/assets/catalog/milk-17d18e5d1f46-400.webp",
  "/assets/catalog/curd-712a7cd13044-400.webp",
  "/assets/catalog/croissant-dff64e026710-400.webp",
  "/brand/korzina.svg",
]);
function allowedResource(input: string) {
  const url = new URL(input, location.origin);
  return (
    url.origin === location.origin &&
    !url.search &&
    !url.hash &&
    (photos.has(url.pathname) || /^\/assets\/[\w-]+\.(?:js|css|woff2)$/u.test(url.pathname))
  );
}
export function installResourceGuards() {
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (
      ["src", "srcset", "href", "data", "poster", "action", "formaction"].includes(name.toLowerCase()) &&
      !(this instanceof HTMLAnchorElement) &&
      !(this instanceof SVGElement && value.startsWith("#"))
    ) {
      const values = name.toLowerCase() === "srcset" ? value.split(",").map((s) => s.trim().split(/\s/u)[0]) : [value];
      if (values.some((v) => v && !allowedResource(v))) missing("resource", value);
    }
    return setAttribute.call(this, name, value);
  };
  for (const [prototype, property] of [
    [HTMLImageElement.prototype, "src"],
    [HTMLImageElement.prototype, "srcset"],
    [HTMLScriptElement.prototype, "src"],
    [HTMLLinkElement.prototype, "href"],
    [HTMLIFrameElement.prototype, "src"],
  ] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, property);
    if (!descriptor?.set) continue;
    Object.defineProperty(prototype, property, {
      ...descriptor,
      set(value: string) {
        const values = property === "srcset" ? value.split(",").map((s) => s.trim().split(/\s/u)[0]) : [value];
        if (values.some((v) => v && !allowedResource(v))) missing("resource", value);
        descriptor.set?.call(this, value);
      },
    });
  }
}
