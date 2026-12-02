import { afterEach, expect, it, vi } from "vitest";
import { publishedAssetsReady } from "./published-assets";

const sha = "a".repeat(40);
const html = `<meta name="build-revision" content="${sha}"><script src="/assets/index.js"></script><link href="/assets/index.css">`;
const paths = ["/assets/index.js", "/assets/index.css", "/assets/PaymentScreen.js", "/assets/lazy.css"];
function published(overrides: Record<string, Response> = {}, revision = sha, assets = paths) {
  const fetcher = vi.fn(async (input: string | URL) => {
    const path = new URL(input).pathname;
    return (
      overrides[path] ??
      (path === `/assets/manifest-${sha}.json`
        ? Response.json({ revision, assets })
        : new Response("body", { headers: { "Content-Type": path.endsWith(".css") ? "text/css" : "text/javascript" } }))
    );
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
it("does not report ready when a lazy chunk returns SPA HTML with status 200", async () => {
  published({ "/assets/PaymentScreen.js": new Response(html, { headers: { "Content-Type": "text/html" } }) });
  expect(await publishedAssetsReady("https://demo.example/?shop=test2", html, sha)).toBe(false);
});
it("checks every emitted JS and CSS, including lazy CSS", async () => {
  const fetcher = published();
  expect(await publishedAssetsReady("https://demo.example", html, sha)).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname).sort()).toEqual(
    [`/assets/manifest-${sha}.json`, ...paths].sort(),
  );
});
it.each([
  ["wrong SHA", "b".repeat(40), paths],
  ["empty", sha, []],
  ["missing entry", sha, ["/assets/lazy.js"]],
  ["foreign URL", sha, [...paths, "https://other.example/assets/lazy.js"]],
  ["traversal", sha, [...paths, "/assets/../api/shop.js"]],
])("rejects %s manifest", async (_, revision, assets) => {
  published({}, revision, assets);
  expect(await publishedAssetsReady("https://demo.example", html, sha)).toBe(false);
});
it("rejects unpublished manifest and lazy CSS", async () => {
  published({ [`/assets/manifest-${sha}.json`]: new Response(html, { headers: { "Content-Type": "text/html" } }) });
  expect(await publishedAssetsReady("https://demo.example", html, sha)).toBe(false);
  published({ "/assets/lazy.css": new Response("missing", { status: 404 }) });
  expect(await publishedAssetsReady("https://demo.example", html, sha)).toBe(false);
});
