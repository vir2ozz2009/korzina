import { env } from "cloudflare:workers";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, expect, it, vi } from "vitest";
import { app } from "../../index";
import { setupPlatformDatabase } from "../../testing/platform";
import { botFixtureKey } from "../../testing/shop-bot";

beforeAll(setupPlatformDatabase);

it("bootstrap exposes a challenge without granting administrator access", async () => {
  const bindings = {
    ...env,
    APP_ENV: "production",
    BOOTSTRAP_TELEGRAM_CLIENT_ID: "12345",
    PLATFORM_ADMIN_TELEGRAM_IDS: "90011",
  };
  const admin = await app.fetch(new Request("https://console.korzina.app/api/platform/admin/shops"), bindings);
  expect(admin.status).toBe(403);
  const challenge = await app.fetch(
    new Request("https://console.korzina.app/api/platform/bootstrap/challenge"),
    bindings,
  );
  expect(challenge.status).toBe(200);
  expect(await challenge.json()).toMatchObject({ clientId: "12345" });
  expect(challenge.headers.get("set-cookie")).toContain("HttpOnly");
});

it("valid Telegram signature and allowed ID create a session once; other IDs and replay are denied", async () => {
  const diagnostic = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const key = { ...(await exportJWK(publicKey)), kid: "bootstrap-test", alg: "RS256", use: "sig" };
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === "oauth.telegram.org") return Promise.resolve(Response.json({ keys: [key] }));
    if (url.hostname === "api.cloudflare.com") return Promise.resolve(Response.json({ success: true, result: [] }));
    if (url.hostname === "bootstrap-example.korzina.app") return app.fetch(new Request(url, init), bindings);
    return realFetch(input, init);
  });
  const bindings = {
    ...env,
    APP_ENV: "production",
    BOOTSTRAP_TELEGRAM_CLIENT_ID: "12345",
    PLATFORM_ADMIN_TELEGRAM_IDS: "90011",
    ENCRYPTION_KEY: botFixtureKey,
    ADDRESS_READ_TOKEN: "test-token",
  };
  const base = "https://console.korzina.app";
  async function challenge() {
    const response = await app.fetch(
      new Request(`${base}/api/platform/bootstrap/challenge`, { headers: { "CF-Connecting-IP": crypto.randomUUID() } }),
      bindings,
    );
    const { nonce } = await response.json<{ nonce: string }>();
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    if (!cookie) throw new Error("Missing challenge cookie");
    return { nonce, cookie };
  }
  async function signed(nonce: string, id: number | string | undefined) {
    return new SignJWT({ id, nonce })
      .setProtectedHeader({ alg: "RS256", kid: "bootstrap-test" })
      .setIssuer("https://oauth.telegram.org")
      .setAudience("12345")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }
  async function login(cookie: string, idToken: string) {
    return app.fetch(
      new Request(`${base}/api/platform/bootstrap/login`, {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
          "CF-Connecting-IP": crypto.randomUUID(),
          Origin: base,
        },
        body: JSON.stringify({ idToken }),
      }),
      bindings,
    );
  }
  try {
    const wrong = await challenge();
    expect((await login(wrong.cookie, await signed(wrong.nonce, 90012))).status).toBe(403);
    expect(diagnostic).toHaveBeenCalledWith(JSON.stringify({ event: "bootstrap_login_rejected", stage: "allowlist" }));
    const valid = await challenge();
    const jwt = await signed(valid.nonce, 90011);
    expect((await login(valid.cookie, `${jwt}x`)).status).toBe(403);
    expect((await login(valid.cookie, await signed("wrong-nonce", 90011))).status).toBe(403);
    const wrongAudience = await new SignJWT({ id: 90011, nonce: valid.nonce })
      .setProtectedHeader({ alg: "RS256", kid: "bootstrap-test" })
      .setIssuer("https://oauth.telegram.org")
      .setAudience("different-client")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
    expect((await login(valid.cookie, wrongAudience)).status).toBe(403);
    const response = await login(valid.cookie, jwt);
    expect(response.status).toBe(200);
    const cookie = response.headers.get("set-cookie")?.match(/korzina_admin=[a-f0-9]{64}/)?.[0];
    if (!cookie) throw new Error("Missing admin cookie");
    expect((await login(valid.cookie, jwt)).status).toBe(403);
    const textId = await challenge();
    expect((await login(textId.cookie, await signed(textId.nonce, "90011"))).status).toBe(200);
    const invalidTextId = await challenge();
    expect((await login(invalidTextId.cookie, await signed(invalidTextId.nonce, "090011"))).status).toBe(403);
    const wrongTextId = await challenge();
    expect((await login(wrongTextId.cookie, await signed(wrongTextId.nonce, "90012"))).status).toBe(403);
    const missingId = await challenge();
    expect((await login(missingId.cookie, await signed(missingId.nonce, undefined))).status).toBe(403);
    const headers = {
      Cookie: cookie,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      Origin: base,
    };
    const created = await app.fetch(
      new Request(`${base}/api/platform/admin/shops`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Test", slug: "bootstrap-example", country: "RU" }),
      }),
      bindings,
    );
    expect(created.status).toBe(201);
    expect(
      (
        await app.fetch(new Request(`${base}/api/platform/admin/shops`, { headers: { Cookie: cookie } }), {
          ...bindings,
          PLATFORM_ADMIN_TELEGRAM_IDS: "90012",
        })
      ).status,
    ).toBe(403);
  } finally {
    diagnostic.mockRestore();
    vi.unstubAllGlobals();
  }
});
