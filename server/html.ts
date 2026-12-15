import { exports } from "cloudflare:workers";
import { type ShopContext, shopContextContract } from "../src/shared/contracts/shop-context";
import { ApiError } from "../src/shared/errors";
import { showcasePath } from "../src/shared/showcase";
import { DEFAULT_THEME, themeStyle } from "../src/shared/theme-presets";
import { cookieValue, customerCookie, sessionCookie } from "./auth/cookies";
import { tokenHash } from "./auth/tokens";
import { isDemoPath } from "./development";
import { customerTtl } from "./modules/auth/service";
import { shopContexts } from "./platform/shop-context";
import { hasTeamAccess } from "./platform/shop-preview";
import { showcaseHtml } from "./showcase-html";

export function themedHtml(response: Response, context: ShopContext, shopTheme: boolean): Response {
  const encoded = JSON.stringify(context).replace(/</g, "\\u003c");
  const result = new HTMLRewriter()
    .on("html", {
      element: (element) => {
        element.setAttribute("style", themeStyle(shopTheme ? context.theme : DEFAULT_THEME));
      },
    })
    .on("head", {
      element(element) {
        element.append(`<script id="shop-context" type="application/json">${encoded}</script>`, { html: true });
        const src = shopTheme && context.profile?.logo?.src;
        if (src) {
          const escaped = src.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;").replace(/</gu, "&lt;");
          element.append(`<meta property="og:image" content="${escaped}">`, { html: true });
        }
      },
    })
    .on("title", {
      element: (element) => {
        if (shopTheme) element.setInnerContent(context.name);
      },
    })
    .transform(response);
  result.headers.set("Cache-Control", "no-store");
  result.headers.delete("ETag");
  return result;
}

export async function serveHtml(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (showcasePath(url.pathname)) return showcaseHtml(request, env);
  if (env.APP_ENV === "production" && url.hostname === "console.korzina.app" && url.pathname === "/") {
    return new Response(
      `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Korzina — вход</title></head><body><main><h1>Korzina</h1><p>Войдите через Telegram, чтобы создать магазин и управлять им.</p><button id="login" disabled>Войти через Telegram</button><p id="status" role="status">Подготавливаем вход…</p></main><script src="https://oauth.telegram.org/js/telegram-login.js?6"></script><script>
      const button = document.getElementById('login'); const status = document.getElementById('status'); let challenge;
      async function prepare() { try { const response = await fetch('/api/platform/bootstrap/challenge'); if (!response.ok) throw Error(); challenge = await response.json(); if (!window.Telegram?.Login) throw Error(); button.disabled = false; status.textContent = ''; } catch { status.textContent = 'Вход временно недоступен. Обновите страницу.'; } }
      button.onclick = () => { button.disabled = true; Telegram.Login.auth({client_id: Number(challenge.clientId), scope: ['profile'], nonce: challenge.nonce, lang: 'ru'}, async (data) => { try { if (!data.id_token) throw Error(); const response = await fetch('/api/platform/bootstrap/login', {method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({idToken:data.id_token})}); if (!response.ok) throw Error(); location.assign('/admin'); } catch { await prepare(); status.textContent = 'Вход не подтверждён. Попробуйте ещё раз.'; } }); }; prepare();
      </script></body></html>`,
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }
  if (env.APP_ENV === "production" && isDemoPath(url.pathname)) {
    return new Response("Не найдено", { status: 404 });
  }
  const response = await env.ASSETS.fetch(request);
  if (!response.headers.get("Content-Type")?.includes("text/html") || !response.ok) return response;
  if (
    env.APP_ENV === "production" &&
    url.hostname === "console.korzina.app" &&
    /^\/(?:admin|seller)(?:\/|$)/.test(url.pathname)
  ) {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, { status: response.status, headers });
  }
  try {
    const isShop = !/^\/(seller|admin)(\/|$)/.test(url.pathname);
    const shop = await shopContexts.read(request, env, false, isShop, url.pathname === "/");
    const teamPreview = shop.status === "draft" && (await hasTeamAccess(request, env.PLATFORM, shop));
    const context =
      shop.status !== "draft"
        ? shop
        : teamPreview
          ? { ...shop, teamPreview }
          : shopContextContract.parse({
              id: shop.id,
              slug: shop.slug,
              status: shop.status,
              plan: shop.plan,
              createdAt: shop.createdAt,
              name: "Магазин",
              features: { promotions: false },
              theme: DEFAULT_THEME,
            });
    const page = themedHtml(
      response,
      { ...context, hasReceiving: isShop && (context.status === "active" || teamPreview) },
      isShop,
    );
    const name = customerCookie(context.id);
    const token = request.method === "GET" ? cookieValue(request, name) : undefined;
    if (token && /^[a-f0-9]{64}$/u.test(token)) {
      const shop = exports.Shop.get(exports.Shop.idFromName(context.id));
      const renewed = await shop.extendBuyerVisit(context.id, await tokenHash(token)).catch(() => false);
      if (renewed) page.headers.append("Set-Cookie", sessionCookie(request, name, token, customerTtl));
    }
    return page;
  } catch (error) {
    const status = error instanceof ApiError && error.code === "SHOP_NOT_FOUND" ? 404 : 503;
    return new Response(status === 404 ? "Магазин не найден" : "Магазин временно недоступен. Обновите страницу.", {
      status,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
