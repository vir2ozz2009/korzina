// The server marks only a permitted demo response. A URL/query alone grants nothing.
export const showcasePath = (path: string) => /^\/showcase\/seller(?:\/|$)/u.test(path);
export const sellerShowcase =
  import.meta.env.DEV_SCREENS &&
  typeof document !== "undefined" &&
  showcasePath(location.pathname) &&
  document.querySelector('meta[name="seller-showcase"]')?.getAttribute("content") === "demo";
export const showcaseUnavailable = "Недоступно в демонстрации";
export function refuseShowcaseAction() {
  window.dispatchEvent(new CustomEvent("showcase:notice", { detail: showcaseUnavailable }));
}

export function showcaseUrl(url: URL, output: boolean) {
  const path = url.pathname.replace(/^\/showcase(?=\/seller(?:\/|$))/u, "");
  const internal = /^\/seller(?:\/|$)/u.test(path) ? path : "/seller/unavailable";
  url.pathname = output ? `/showcase${internal}` : internal;
  for (const key of ["shop", "store", "viewer", "telegram"]) url.searchParams.delete(key);
  if (!output) url.searchParams.set("store", "showcase-example");
  const back = url.searchParams.get("back");
  if (back) {
    // Nested back links grant no shop context and cannot escape the mode.
    let target: URL;
    try {
      target = new URL(back, url.origin);
    } catch {
      url.searchParams.delete("back");
      return url;
    }
    if (target.origin !== url.origin || !/^\/(?:showcase\/)?seller(?:\/|$)/u.test(target.pathname))
      url.searchParams.delete("back");
    else {
      target.pathname = target.pathname.replace(/^\/showcase/u, "");
      for (const key of ["shop", "store", "viewer", "telegram", "back"]) target.searchParams.delete(key);
      url.searchParams.set("back", target.pathname + target.search);
    }
  }
  url.hash = "";
  return url;
}
