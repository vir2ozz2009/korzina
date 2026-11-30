import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { sellerFixture } from "../testing/auth";
import { setupPlatformDatabase } from "../testing/platform";
import { resolveShop } from "./resolve-shop";

beforeAll(async () => {
  await setupPlatformDatabase();
  await env.PLATFORM.prepare("INSERT INTO domains(host,shop_id) VALUES (?,?)")
    .bind("test2.korzina.app", "korzina-demo-test2")
    .run();
});
it("preview не использует снимок магазина из кеша demo", async () => {
  const request = new Request("https://demo.korzina.app/?shop=test2");
  const demo = await resolveShop(request, env.PLATFORM, "demo");
  await env.PLATFORM.prepare("UPDATE shops SET name = ? WHERE slug = ?").bind("Preview shop", "test2").run();
  expect((await resolveShop(request, env.PLATFORM, "preview"))?.name).toBe("Preview shop");
  expect((await resolveShop(request, env.PLATFORM, "demo"))?.name).toBe(demo?.name);
});

it("production host не подменяется предпросмотром другого магазина даже при членстве", async () => {
  const seller = await sellerFixture("korzina-demo-lavka");
  const headers = {
    "x-korzina-preview-shop": "lavka",
    "x-korzina-preview-session": seller.headers.Authorization.slice(7),
  };
  await expect(
    resolveShop(new Request("https://test2.korzina.app/", { headers }), env.PLATFORM, "production"),
  ).rejects.toMatchObject({ code: "SHOP_NOT_FOUND" });
  await expect(
    resolveShop(new Request("https://unknown.korzina.app/", { headers }), env.PLATFORM, "production"),
  ).rejects.toMatchObject({ code: "SHOP_NOT_FOUND" });
  expect(
    await resolveShop(new Request("https://lavka.korzina.app/", { headers }), env.PLATFORM, "production"),
  ).toBeUndefined();
});

it("production разрешает только закреплённый host, а служебный предпросмотр проверяет членство", async () => {
  const seller = await sellerFixture("korzina-demo-lavka");
  const headers = {
    "x-korzina-preview-shop": "lavka",
    "x-korzina-preview-session": seller.headers.Authorization.slice(7),
  };
  expect(
    (await resolveShop(new Request("https://test2.korzina.app/?shop=lavka"), env.PLATFORM, "production"))?.slug,
  ).toBe("test2");
  expect(
    await resolveShop(new Request("https://demo.korzina.app/?shop=lavka"), env.PLATFORM, "production"),
  ).toBeUndefined();
  expect(
    (await resolveShop(new Request("https://console.korzina.app/", { headers }), env.PLATFORM, "production"))?.slug,
  ).toBe("lavka");
  await expect(
    resolveShop(
      new Request("https://console.korzina.app/", {
        headers: { "x-korzina-preview-shop": "lavka" },
      }),
      env.PLATFORM,
      "production",
    ),
  ).rejects.toMatchObject({ code: "SHOP_NOT_FOUND" });
});

it("production повторно проверяет назначение host после смены владельца адреса", async () => {
  const host = "release-reassigned.korzina.app";
  const request = new Request(`https://${host}/`);
  await env.PLATFORM.prepare("INSERT INTO domains(host,shop_id) VALUES (?,?)").bind(host, "korzina-demo-test2").run();
  try {
    expect((await resolveShop(request, env.PLATFORM, "production"))?.id).toBe("korzina-demo-test2");
    await env.PLATFORM.prepare("UPDATE domains SET shop_id=? WHERE host=?").bind("korzina-demo-lavka", host).run();
    expect((await resolveShop(request, env.PLATFORM, "production"))?.id).toBe("korzina-demo-lavka");
  } finally {
    await env.PLATFORM.prepare("DELETE FROM domains WHERE host=?").bind(host).run();
  }
});
