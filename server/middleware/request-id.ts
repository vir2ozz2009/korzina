import { createMiddleware } from "hono/factory";

export const requestId = createMiddleware(async (c, next) => {
  // The public Worker generates the ID; client-supplied IDs are never trusted.
  c.header("X-Request-Id", crypto.randomUUID());
  c.header("Cache-Control", c.req.path === "/api/seller/cashback/statistics" ? "private, no-store" : "no-store");
  await next();
});
