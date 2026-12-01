import { env } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { app } from "../index";
import { customerTtl } from "../modules/auth/service";
import { openAdminSession } from "../platform/admin/access";
import { setupPlatform } from "../testing/platform";

beforeAll(setupPlatform);
const bindings = { ...env, PLATFORM_ADMIN_TELEGRAM_IDS: "90099" };
const root = "https://demo.korzina.app/api/platform/admin/recovery";
const post = (path: string, body: object, token?: string) =>
  app.fetch(
    new Request(root + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
    bindings,
  );
it("PF-B: only an allowed platform admin can prepare; apply requires a separate shop-bound confirmation", async () => {
  expect((await post("/backup", {})).status).toBe(403);
  const { token } = await openAdminSession(env.PLATFORM, bindings, "90099", Date.now() + customerTtl * 1000);
  const backup = await post("/backup", {}, token);
  expect(backup.status).toBe(201);
  const { run } = await backup.json<{ run: string }>();
  const prepared = await post("/korzina-demo-test2/prepare", { run }, token);
  expect(prepared.status).toBe(200);
  const data = await prepared.json<{ id: string; confirmation: string }>();
  expect((await post("/korzina-demo-test2/apply", { ...data, confirmShop: "other-shop" }, token)).status).toBe(400);
  expect((await post("/korzina-demo-test2/apply", { ...data, confirmShop: "korzina-demo-test2" }, token)).status).toBe(
    200,
  );
});
