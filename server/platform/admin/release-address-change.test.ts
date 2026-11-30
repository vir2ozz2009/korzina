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

it("RELEASE-SIMPLE: ошибка подготовки нового адреса не отключает прежний черновик; повтор завершает смену", async () => {
  const { token } = await grant();
  const oldSlug = "release-rename-before";
  const nextSlug = "release-rename-after";
  let shopId = "";
  let ready = true;
  let pausedHost = "";
  let entered: (() => void) | undefined;
  let resume: (() => void) | undefined;
  const pause = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const reached = new Promise<void>((resolve) => {
    entered = resolve;
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "api.cloudflare.com") return Response.json({ success: true, result: [] });
      if (!ready) return new Response("not ready", { status: 503 });
      if (url.hostname === pausedHost) {
        entered?.();
        await pause;
      }
      const host = url.hostname;
      const row = await env.PLATFORM.prepare("SELECT shop_id FROM domains WHERE host=?")
        .bind(host)
        .first<{ shop_id: string }>();
      return Response.json({ id: row?.shop_id, environment: "production" });
    }),
  );
  try {
    const headers = {
      Cookie: `korzina_admin=${token}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    };
    const prod = { ...bindings, APP_ENV: "production", ADDRESS_READ_TOKEN: "test-token" };
    const created = await app.fetch(
      new Request(`https://console.korzina.app${endpoint}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Test", slug: oldSlug, country: "VN" }),
      }),
      prod,
    );
    expect(created.status).toBe(201);
    shopId = ((await created.json()) as { id: string }).id;
    const key = crypto.randomUUID();
    const send = () =>
      app.fetch(
        new Request(`https://console.korzina.app${endpoint}/${shopId}`, {
          method: "PATCH",
          headers: { ...headers, "Idempotency-Key": key },
          body: JSON.stringify({
            action: "data",
            version: 0,
            name: "Test",
            slug: nextSlug,
            country: "VN",
            currency: "VND",
            timeZone: "Asia/Ho_Chi_Minh",
            theme: { preset: "raspberry" },
          }),
        }),
        prod,
      );
    ready = false;
    expect((await send()).status).toBe(503);
    expect(await env.PLATFORM.prepare("SELECT slug FROM shops WHERE id=?").bind(shopId).first()).toEqual({
      slug: oldSlug,
    });
    expect(
      await resolveShop(new Request(`https://${nextSlug}.korzina.app/`), env.PLATFORM, "production"),
    ).toBeUndefined();
    expect((await app.fetch(new Request(`https://${nextSlug}.korzina.app/api/shop`), prod)).status).toBe(404);
    const pendingHealth = await app.fetch(
      new Request(`https://${nextSlug}.korzina.app/api/platform/address-health`),
      prod,
    );
    expect(await pendingHealth.json()).toMatchObject({ id: shopId, environment: "production" });
    expect(
      await env.PLATFORM.prepare("SELECT shop_id FROM domains WHERE host=?").bind(`${oldSlug}.korzina.app`).first(),
    ).toEqual({ shop_id: shopId });
    expect(
      (await app.fetch(new Request(`https://console.korzina.app${endpoint}/${shopId}`, { headers }), prod)).status,
    ).toBe(200);
    ready = true;
    expect((await send()).status).toBe(200);
    expect(await env.PLATFORM.prepare("SELECT slug FROM shops WHERE id=?").bind(shopId).first()).toEqual({
      slug: nextSlug,
    });
    expect((await resolveShop(new Request(`https://${nextSlug}.korzina.app/`), env.PLATFORM, "production"))?.id).toBe(
      shopId,
    );
    const replace = (slug: string, version = 1) =>
      app.fetch(
        new Request(`https://console.korzina.app${endpoint}/${shopId}`, {
          method: "PATCH",
          headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({
            action: "data",
            version,
            name: "Test",
            slug,
            country: "VN",
            currency: "VND",
            timeZone: "Asia/Ho_Chi_Minh",
            theme: { preset: "raspberry" },
          }),
        }),
        prod,
      );
    ready = false;
    expect((await replace("release-rename-failed")).status).toBe(503);
    ready = true;
    expect((await replace("release-rename-other")).status).toBe(200);
    expect(
      await env.PLATFORM.prepare("SELECT shop_id FROM domains WHERE host=?")
        .bind("release-rename-failed.korzina.app")
        .first(),
    ).toBeNull();
    expect(await env.PLATFORM.prepare("SELECT slug FROM shops WHERE id=?").bind(shopId).first()).toEqual({
      slug: "release-rename-other",
    });
    pausedHost = "release-rename-race-a.korzina.app";
    const first = replace("release-rename-race-a", 2);
    await reached;
    expect((await replace("release-rename-race-b", 2)).status).toBe(200);
    resume?.();
    expect([409, 503]).toContain((await first).status);
    expect(await env.PLATFORM.prepare("SELECT slug FROM shops WHERE id=?").bind(shopId).first()).toEqual({
      slug: "release-rename-race-b",
    });
  } finally {
    resume?.();
    vi.unstubAllGlobals();
  }
});
