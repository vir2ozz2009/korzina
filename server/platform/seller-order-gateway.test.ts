import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { beforeAll, expect, it } from "vitest";
import { handleError } from "../middleware/errors";
import { sellerFixture } from "../testing/auth";
import { setupPlatform } from "../testing/platform";
import { sellerOrderGateway } from "./seller-order-gateway";

const gateway = new Hono<{ Bindings: Env }>().onError(handleError).use("*", sellerOrderGateway);
const paths = ["catalog/access", "receiving/settings", "payments/settings"];
const request = (path: string, headers: HeadersInit = {}, store = "test2") =>
  gateway.fetch(new Request(`https://console.korzina.app/api/seller/${path}?store=${store}&shop=lavka`, { headers }), {
    ...env,
    APP_ENV: "production",
  });

beforeAll(async () => {
  await setupPlatform();
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("UPDATE shops SET status='draft' WHERE slug='test2'"),
    env.PLATFORM.prepare("INSERT INTO domains(host,shop_id) VALUES (?,?)").bind(
      "test2.korzina.app",
      "korzina-demo-test2",
    ),
  ]);
});

it.each(paths)("RS-IP-D01: владелец открывает %s черновика в production", async (path) => {
  const owner = await sellerFixture("korzina-demo-test2");
  const response = await request(path, owner.headers);
  expect(response.status, await response.clone().text()).toBe(200);
  expect(await response.json()).toBeTypeOf("object");
});

it.each(paths)("production %s сохраняет проверку сессии и чужих прав", async (path) => {
  expect((await request(path)).status).toBe(401);
  const outsider = await sellerFixture("korzina-demo-lavka");
  expect((await request(path, outsider.headers)).status).toBe(403);
  const owner = await sellerFixture("korzina-demo-test2");
  await env.PLATFORM.prepare("UPDATE memberships SET revoked_at=? WHERE account_id=?")
    .bind(Date.now(), owner.accountId)
    .run();
  expect((await request(path, owner.headers)).status).toBe(403);
});

it("production не разрешает неизвестный или незавершённый адрес", async () => {
  const owner = await sellerFixture("korzina-demo-test2");
  expect((await request(paths[0], owner.headers, "unknown-store")).status).toBe(404);
  await env.PLATFORM.prepare("INSERT INTO platform_settings(key,value) VALUES (?,?)")
    .bind("address-pending:korzina-demo-test2", "test2")
    .run();
  try {
    expect((await request(paths[0], owner.headers)).status).toBe(404);
  } finally {
    await env.PLATFORM.prepare("DELETE FROM platform_settings WHERE key=?")
      .bind("address-pending:korzina-demo-test2")
      .run();
  }
});
