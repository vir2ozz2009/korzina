export async function showcaseHtml(request: Request, env: Env) {
  const url = new URL(request.url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (env.APP_ENV === "production" || (!local && (env.APP_ENV !== "demo" || url.origin !== "https://demo.korzina.app")))
    return new Response("Не найдено", { status: 404 });
  const response = await env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }));
  const html = await response.text();
  const development = local && /src=["']\/(?:src\/|@vite\/)/u.test(html);
  const shell = new Response(html, response);
  const page = new HTMLRewriter()
    .on("head", {
      element(element) {
        element.append('<meta name="seller-showcase" content="demo">', { html: true });
      },
    })
    .transform(shell);
  page.headers.set("Cache-Control", "no-store");
  page.headers.delete("Set-Cookie");
  page.headers.delete("ETag");
  page.headers.set("Referrer-Policy", "no-referrer");
  // Local Vite needs its own module graph/HMR; the public demo has no connections.
  if (!development)
    page.headers.set(
      "Content-Security-Policy",
      [
        "default-src 'none'",
        `script-src ${url.origin}/assets/`,
        "style-src 'self' 'unsafe-inline'",
        `font-src ${url.origin}/assets/`,
        `img-src ${url.origin}/brand/korzina.svg ${url.origin}/assets/catalog/milk-17d18e5d1f46-400.webp ${url.origin}/assets/catalog/curd-712a7cd13044-400.webp ${url.origin}/assets/catalog/croissant-dff64e026710-400.webp`,
        "connect-src 'none'",
        "worker-src 'none'",
        "frame-src 'none'",
        "object-src 'none'",
        "form-action 'none'",
        "base-uri 'none'",
      ].join("; "),
    );
  return page;
}
