import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { beforeAll, expect, it } from "vitest";
import { digest } from "../../auth/tokens";
import { app } from "../../index";
import { handleError } from "../../middleware/errors";
import { setupPlatform } from "../../testing/platform";
import { sellerOrderGateway } from "../seller-order-gateway";
import { builderKeySetting } from "./session";

const key = "a".repeat(64);
const gateway = new Hono<{ Bindings: Env }>().onError(handleError).use("*", sellerOrderGateway);
const seller = (path: string, token: string) =>
  gateway.fetch(
    new Request(`https://console.korzina.app/api/seller/${path}?store=test2`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    { ...env, APP_ENV: "production" },
  );
const session = (slug: string, builderKey?: string) =>
  app.fetch(
    new Request("https://demo.korzina.app/api/platform/builder/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(builderKey && { "x-korzina-builder-key": builderKey }) },
      body: JSON.stringify({ slug }),
    }),
    env,
  );

beforeAll(async () => {
  await setupPlatform();
  await env.PLATFORM.batch([
    env.PLATFORM.prepare("UPDATE shops SET status='draft' WHERE slug='test2'"),
    env.PLATFORM.prepare("INSERT INTO domains(host,shop_id) VALUES (?,?)").bind(
      "test2.korzina.app",
      "korzina-demo-test2",
    ),
    env.PLATFORM.prepare("INSERT INTO platform_settings(key,value) VALUES (?,?)").bind(
      builderKeySetting,
      await digest(key),
    ),
  ]);
});

it("без ключа или с чужим ключом сессия сборщика не выдаётся", async () => {
  expect((await session("test2")).status).toBe(401);
  expect((await session("test2", "b".repeat(64))).status).toBe(401);
  expect((await session("test2", "short")).status).toBe(401);
});

it("сборщик работает только с черновиком", async () => {
  expect((await session("lavka", key)).status).toBe(403);
  expect((await session("unknown-shop", key)).status).toBe(404);
});

it("сборщик наполняет черновик штатными командами, но без денег и запуска", async () => {
  const response = await session("test2", key);
  expect(response.status, await response.clone().text()).toBe(200);
  const { token } = await response.json<{ token: string }>();
  for (const path of ["catalog/access", "receiving/settings", "payments/settings"])
    expect((await seller(path, token)).status, path).toBe(200);
  const member = await env.PLATFORM.prepare(
    "SELECT role,team_role AS teamRole,permissions,display_name AS name FROM memberships WHERE account_id='shop-builder' AND shop_id='korzina-demo-test2'",
  ).first<{ role: string; teamRole: string; permissions: string; name: string }>();
  expect(member).toMatchObject({ role: "employee", teamRole: "manager", name: "Сборщик Korzina" });
  const permissions: string[] = JSON.parse(member?.permissions ?? "[]");
  for (const forbidden of ["publish", "orders", "payments", "refunds", "team", "bot", "exports"])
    expect(permissions).not.toContain(forbidden);
});

it("после выхода магазина из черновика сессия сборщика перестаёт действовать", async () => {
  const { token } = await (await session("test2", key)).json<{ token: string }>();
  await env.PLATFORM.prepare("UPDATE shops SET status='active' WHERE slug='test2'").run();
  try {
    expect((await seller("catalog/access", token)).status).toBe(403);
  } finally {
    await env.PLATFORM.prepare("UPDATE shops SET status='draft' WHERE slug='test2'").run();
  }
});

it("отозванный ключ больше не выдаёт сессий", async () => {
  await env.PLATFORM.prepare("DELETE FROM platform_settings WHERE key=?").bind(builderKeySetting).run();
  try {
    expect((await session("test2", key)).status).toBe(401);
  } finally {
    await env.PLATFORM.prepare("INSERT INTO platform_settings(key,value) VALUES (?,?)")
      .bind(builderKeySetting, await digest(key))
      .run();
  }
});
