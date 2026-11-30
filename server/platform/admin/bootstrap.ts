import { Hono } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { ApiError } from "../../../src/shared/errors";
import type { AuthSecrets } from "../../auth/config";
import { cookieValue, sessionCookie } from "../../auth/cookies";
import { authBodyLimit, authCommand } from "../../auth/request";
import { newToken, tokenHash } from "../../auth/tokens";
import { type CommandVariables, digest } from "../../middleware/idempotency";
import { RateLimiter, rateLimit } from "../../middleware/rate-limit";
import { scheduleSellerCleanup } from "../cleanup";
import { adminCookie, isPlatformAdmin } from "./access";

const jwks = createRemoteJWKSet(new URL("https://oauth.telegram.org/.well-known/jwks.json"));
const denied = (stage: string) => {
  console.warn(JSON.stringify({ event: "bootstrap_login_rejected", stage }));
  return new ApiError("FORBIDDEN", "Вход не подтверждён");
};
const challengeCookie = "korzina_admin_challenge";

async function verifyBootstrapToken(token: string, clientId: string, nonce: string) {
  let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      issuer: "https://oauth.telegram.org",
      audience: clientId,
      algorithms: ["RS256"],
      maxTokenAge: "5m",
      requiredClaims: ["iat", "exp", "nonce"],
    }));
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    const stage =
      code === "ERR_JWKS_TIMEOUT"
        ? "keys_timeout"
        : code === "ERR_JWKS_NO_MATCHING_KEY"
          ? "key_mismatch"
          : code === "ERR_JWT_CLAIM_VALIDATION_FAILED" || code === "ERR_JWT_EXPIRED"
            ? "claims"
            : code === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED"
              ? "signature"
              : "token_verification";
    throw denied(stage);
  }
  if (payload.nonce !== nonce) throw denied("nonce");
  if (payload.id === undefined || payload.id === null) throw denied("identity_missing");
  const id = typeof payload.id === "number" && Number.isSafeInteger(payload.id) ? String(payload.id) : payload.id;
  if (typeof id !== "string" || !/^[1-9][0-9]{0,15}$/.test(id) || !Number.isSafeInteger(Number(id)))
    throw denied("identity_format");
  return id;
}

export const bootstrapRoutes = new Hono<{ Bindings: Env & AuthSecrets; Variables: CommandVariables }>()
  .use(
    "*",
    rateLimit(new RateLimiter(15), (r) => r.headers.get("CF-Connecting-IP") ?? "local"),
  )
  .get("/challenge", (c) => {
    const clientId = c.env.BOOTSTRAP_TELEGRAM_CLIENT_ID;
    if (
      c.env.APP_ENV !== "production" ||
      new URL(c.req.url).hostname !== "console.korzina.app" ||
      !/^[1-9][0-9]{0,15}$/.test(clientId ?? "")
    )
      throw denied("configuration");
    const nonce = newToken();
    c.header("Cache-Control", "no-store");
    c.header("Set-Cookie", sessionCookie(c.req.raw, challengeCookie, nonce, 300));
    return c.json({ clientId, nonce });
  })
  .post("/login", authBodyLimit, authCommand, async (c) => {
    const clientId = c.env.BOOTSTRAP_TELEGRAM_CLIENT_ID;
    const nonce = cookieValue(c.req.raw, challengeCookie);
    if (
      c.env.APP_ENV !== "production" ||
      new URL(c.req.url).hostname !== "console.korzina.app" ||
      !clientId ||
      !nonce ||
      !/^[a-f0-9]{64}$/.test(nonce)
    )
      throw denied("challenge");
    const input = await c.req.json<{ idToken?: unknown }>();
    if (typeof input.idToken !== "string" || input.idToken.length > 16384) throw denied("token_format");
    const telegramId = await verifyBootstrapToken(input.idToken, clientId, nonce);
    if (!isPlatformAdmin(telegramId, c.env.PLATFORM_ADMIN_TELEGRAM_IDS)) throw denied("allowlist");
    const token = newToken();
    const now = Date.now();
    try {
      await c.env.PLATFORM.batch([
        c.env.PLATFORM.prepare(
          "INSERT INTO accounts(id,telegram_id) VALUES (?,?) ON CONFLICT(telegram_id) DO NOTHING",
        ).bind(crypto.randomUUID(), telegramId),
        c.env.PLATFORM.prepare(
          "INSERT OR IGNORE INTO platform_admins(account_id) SELECT id FROM accounts WHERE telegram_id=?",
        ).bind(telegramId),
        c.env.PLATFORM.prepare(
          "INSERT INTO platform_commands(account_id,key,fingerprint,result,created_at) SELECT id,?,?,?,? FROM accounts WHERE telegram_id=?",
        ).bind(await digest(`bootstrap:${nonce}`), "bootstrap", "{}", now, telegramId),
        c.env.PLATFORM.prepare(
          "INSERT INTO admin_sessions(token_hash,account_id,expires_at) SELECT ?,id,? FROM accounts WHERE telegram_id=?",
        ).bind(await tokenHash(token), now + 12 * 60 * 60 * 1000, telegramId),
      ]);
    } catch {
      throw denied("session_write");
    }
    await scheduleSellerCleanup();
    c.header("Cache-Control", "no-store");
    c.header("Set-Cookie", sessionCookie(c.req.raw, challengeCookie, "", 0), { append: true });
    c.header("Set-Cookie", sessionCookie(c.req.raw, adminCookie, token, 12 * 60 * 60), { append: true });
    return c.json({ ok: true });
  });
