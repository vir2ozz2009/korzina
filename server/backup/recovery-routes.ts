import { exports } from "cloudflare:workers";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { ApiError } from "../../src/shared/errors";
import { authBodyLimit, authCommand, validationFailure } from "../auth/request";
import { allObjects, backupRoot } from "./media";
import { recoveryFingerprint } from "./recovery-fingerprint";

const coordinator = () => exports.Shop.get(exports.Shop.idFromName("korzina-shop-recovery-coordinator"));
// Mounted after adminRoutes.requireAdmin: no backup data or operation is public.
export const recoveryRoutes = new Hono<{ Bindings: Env; Variables: { actorId: string } }>()
  .use("*", authBodyLimit, authCommand)
  .get("/backups", async (c) =>
    c.json({ runs: (await allObjects(c.env.BACKUPS, `${backupRoot}runs/`)).map((o) => o.key) }),
  )
  .post("/backup", async (c) => {
    const result = await coordinator().createRecoveryBackup();
    if (!result.ok) throw new ApiError(result.code, result.message);
    return c.json(result.value, 201);
  })
  .get("/:shop/fingerprint", async (c) => c.json(await recoveryFingerprint(c.env, exports, c.req.param("shop"))))
  .post("/:shop/prepare", zValidator("json", z.object({ run: z.string().max(200) }), validationFailure), async (c) => {
    const result = await coordinator().prepareRecovery(c.req.param("shop"), c.req.valid("json").run, c.get("actorId"));
    if (!result.ok) throw new ApiError(result.code, result.message);
    return c.json(result.value);
  })
  .post(
    "/:shop/apply",
    zValidator(
      "json",
      z.object({
        id: z.string().uuid(),
        confirmation: z.string().regex(/^[a-f0-9]{64}$/),
        confirmShop: z.string().max(80),
      }),
      validationFailure,
    ),
    async (c) => {
      const input = c.req.valid("json");
      if (input.confirmShop !== c.req.param("shop"))
        throw new ApiError("VALIDATION", "Подтвердите ID восстанавливаемого магазина");
      const result = await coordinator().applyRecovery(
        input.confirmShop,
        input.id,
        input.confirmation,
        c.get("actorId"),
      );
      if (!result.ok) throw new ApiError(result.code, result.message);
      return c.json(result.value);
    },
  );
