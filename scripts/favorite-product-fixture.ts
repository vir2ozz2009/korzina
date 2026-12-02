import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { htmlFixture } from "../e2e/favorite-product-data.ts";
import { favoriteFixture } from "../e2e/favorite-product-fixture.ts";

const root = resolve(".cloudflare/output/v1/workers/default/assets");
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".json": "application/json",
  ".png": "image/png",
};
export function fixtureResponse(fixture: ReturnType<typeof favoriteFixture>, url: URL, body: unknown, key?: string) {
  const data = fixture.route(url, body, key);
  return data === undefined
    ? { status: 404, json: { error: { message: "Нет данных для этого маршрута фикстуры" } } }
    : { status: 200, json: data };
}

if (import.meta.main) {
  const sessions = new Map<string, ReturnType<typeof favoriteFixture>>();
  const html = await readFile(resolve(root, "index.html"), "utf8");
  const port = Number(process.argv[2] ?? 4313);
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const id = req.headers.cookie?.match(/(?:^|; )favoritefixture=([\da-f-]+)/u)?.[1] ?? crypto.randomUUID();
      res.setHeader("Set-Cookie", `favoritefixture=${id}; Path=/; HttpOnly; SameSite=Strict`);
      if (!sessions.has(id) || url.searchParams.has("scene"))
        sessions.set(id, favoriteFixture(url.searchParams.get("scene") ?? "first"));
      const fixture = sessions.get(id)!;
      if (url.pathname.startsWith("/api/")) {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const response = fixtureResponse(
          fixture,
          url,
          raw ? JSON.parse(raw) : undefined,
          String(req.headers["idempotency-key"] ?? ""),
        );
        res.writeHead(response.status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(response.json));
        return;
      }
      if (url.pathname.startsWith("/assets/") || extname(url.pathname)) {
        const path = resolve(root, `.${url.pathname}`);
        if (!path.startsWith(root + sep)) throw Error();
        const data = await readFile(path);
        res.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" });
        res.end(data);
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(htmlFixture(html, fixture.published));
    } catch {
      res.writeHead(404);
      res.end();
    }
  }).listen(port, "127.0.0.1", () => console.log(`Favorite product fixture http://127.0.0.1:${port}`));
}
