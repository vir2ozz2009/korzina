import { env } from "cloudflare:workers";
import { beforeAll, expect, it, vi } from "vitest";
import { app } from "../../index";
import { customerTtl } from "../../modules/auth/service";
import { setupPlatformDatabase } from "../../testing/platform";
import { botFixtureKey } from "../../testing/shop-bot";
import { resolveShop } from "../resolve-shop";
import { openAdminSession } from "./access";

beforeAll(setupPlatformDatabase);
const accountId = "release-admin-fixture";
const telegramId = "90011";
const bindings = { ...env, PLATFORM_ADMIN_TELEGRAM_IDS: telegramId, ENCRYPTION_KEY: botFixtureKey };
const endpoint = "/api/platform/admin/shops";
async function grant() {
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("INSERT INTO accounts(id,telegram_id) VALUES(?,?) ON CONFLICT(id) DO NOTHING").bind(
      accountId,
      telegramId,
    ),
    env.PLATFORM.prepare("INSERT INTO platform_admins(account_id) VALUES(?) ON CONFLICT(account_id) DO NOTHING").bind(
      accountId,
    ),
  ]);
  return openAdminSession(env.PLATFORM, bindings, telegramId, Date.now() + customerTtl * 1000);
}

it("RELEASE-SIMPLE: не показывает неподготовленный адрес и повторяет создание после сбоя проверки", async () => {
  const { token } = await grant();
  const input = { name: "Проверка адреса", slug: "release-address-test", country: "VN" };
  const key = crypto.randomUUID();
  const send = () =>
    app.fetch(
      new Request(`https://console.korzina.app${endpoint}`, {
        method: "POST",
        headers: { Cookie: `korzina_admin=${token}`, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(input),
      }),
      { ...bindings, APP_ENV: "production", ADDRESS_READ_TOKEN: "test-token" },
    );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      new URL(String(input)).hostname === "api.cloudflare.com"
        ? Response.json({ success: true, result: [] })
        : new Response("not ready", { status: 503 }),
    ),
  );
  try {
    expect((await send()).status).toBe(503);
    const shop = await env.PLATFORM.prepare("SELECT id FROM shops WHERE slug=?")
      .bind(input.slug)
      .first<{ id: string }>();
    expect(shop).toBeTruthy();
    expect(
      await resolveShop(new Request(`https://${input.slug}.korzina.app/`), env.PLATFORM, "production"),
    ).toBeUndefined();
    expect(
      (
        await app.fetch(new Request(`https://console.korzina.app/api/platform/storefront/${shop?.id}`), {
          ...bindings,
          APP_ENV: "production",
        })
      ).status,
    ).toBe(404);
    const list = await app.fetch(
      new Request(`https://console.korzina.app${endpoint}`, {
        headers: { Cookie: `korzina_admin=${token}` },
      }),
      { ...bindings, APP_ENV: "production" },
    );
    expect(JSON.stringify(await list.json())).not.toContain(input.slug);
    vi.mocked(fetch).mockResolvedValue(Response.json({ id: "wrong-shop", environment: "production" }));
    expect((await send()).status).toBe(503);
    vi.mocked(fetch).mockResolvedValue(Response.json({ id: shop?.id, environment: "production" }));
    const result = await send();
    expect(result.status).toBe(201);
    expect(await result.json()).toMatchObject({ id: shop?.id });
    const count = await env.PLATFORM.prepare("SELECT count(*) AS count FROM shops WHERE slug=?")
      .bind(input.slug)
      .first();
    expect(count).toMatchObject({ count: 1 });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("RELEASE-SIMPLE: занятый DNS и отказ инфраструктуры не создают магазин", async () => {
  const { token } = await grant();
  const slug = "release-external-taken";
  const send = () =>
    app.fetch(
      new Request(`https://console.korzina.app${endpoint}`, {
        method: "POST",
        headers: {
          Cookie: `korzina_admin=${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ name: "Test", slug, country: "VN" }),
      }),
      { ...bindings, APP_ENV: "production", ADDRESS_READ_TOKEN: "test-token" },
    );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      return Response.json({
        success: true,
        result: path.endsWith("/dns_records") ? [{ name: `${slug}.korzina.app` }] : [],
      });
    }),
  );
  try {
    expect((await send()).status).toBe(409);
    vi.mocked(fetch).mockResolvedValue(new Response("error", { status: 503 }));
    expect((await send()).status).toBe(503);
    expect(await env.PLATFORM.prepare("SELECT id FROM shops WHERE slug=?").bind(slug).first()).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("RELEASE-SIMPLE: два разных запроса одного свободного адреса создают один магазин", async () => {
  const { token } = await grant();
  const slug = "release-race-address";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "api.cloudflare.com") return Response.json({ success: true, result: [] });
      const shop = await env.PLATFORM.prepare("SELECT id FROM shops WHERE slug=?").bind(slug).first<{ id: string }>();
      return Response.json({ id: shop?.id, environment: "production" });
    }),
  );
  const send = () =>
    app.fetch(
      new Request(`https://console.korzina.app${endpoint}`, {
        method: "POST",
        headers: {
          Cookie: `korzina_admin=${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ name: "Test", slug, country: "VN" }),
      }),
      { ...bindings, APP_ENV: "production", ADDRESS_READ_TOKEN: "test-token" },
    );
  try {
    const responses = await Promise.all([send(), send()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(
      await env.PLATFORM.prepare("SELECT count(*) AS count FROM shops WHERE slug=?").bind(slug).first(),
    ).toMatchObject({ count: 1 });
  } finally {
    vi.unstubAllGlobals();
  }
});
