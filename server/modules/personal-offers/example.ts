import { z } from "zod";
import { personalOfferInput } from "../../../src/shared/contracts/personal-offer";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { promoContext } from "../promo/cart";
import { exampleCart } from "../promo/example-cart";
import { personalTerms } from "./issue";

export const personalExampleInput = z.strictObject({
  draft: personalOfferInput,
  lines: z
    .array(z.strictObject({ variantId: z.string().min(1).max(120), quantity: z.number().int().min(1).max(999) }))
    .min(1)
    .max(50),
});
export function personalExample(env: ShopEnv["Bindings"], input: z.infer<typeof personalExampleInput>) {
  if (!env.features.promotions) throw new ApiError("FEATURE_DISABLED", "Акции выключены");
  const row = env.storage.sql
    .exec<{ subject: string }>(
      "SELECT subject FROM customer_refs WHERE id=? AND EXISTS(SELECT 1 FROM orders WHERE customer=customer_refs.subject)",
      input.draft.recipientId,
    )
    .toArray()[0];
  if (!row) throw new ApiError("NOT_FOUND", "Покупатель не найден");
  if (!row.subject.startsWith("telegram:"))
    throw new ApiError("VALIDATION", "Личные предложения доступны после входа покупателя через Telegram");
  const now = Date.now();
  const context = promoContext(
    env.storage,
    row.subject,
    true,
    { code: null, alternative: null },
    now,
    false,
    null,
    false,
  );
  const code = input.draft.kind === "code" ? "EXAMPLE" : undefined;
  const terms = personalTerms(input.draft, code);
  if (input.draft.replaceId) {
    const target = env.storage.sql
      .exec<{ revision: number }>(
        `SELECT p.revision FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE l.offer_id=? AND l.customer=? AND l.goal='permanent' AND p.state='published' AND (p.ends_at IS NULL OR p.ends_at>?)`,
        input.draft.replaceId,
        row.subject,
        now,
      )
      .toArray()[0];
    if (!target || target.revision !== input.draft.expectedRevision)
      throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте условия ещё раз");
  }
  const result = exampleCart(
    env,
    { terms, enteredCode: code, lines: input.lines, confirmed: true, completed: context.buyer.completed },
    now,
    { ...context, goal: input.draft.goal, replaceId: input.draft.replaceId },
  );
  const excluded = input.lines.filter(
    (line) => !result.lines.some((item) => item.variantId === line.variantId && item.available),
  );
  return { before: result.before, after: result, excluded, exampleProblem: result.exampleProblem };
}
