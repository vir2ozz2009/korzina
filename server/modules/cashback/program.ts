import { z } from "zod";
import { type CashbackProgram, cashbackProgram, cashbackTerms } from "../../../src/shared/contracts/cashback";
import { ApiError } from "../../../src/shared/errors";

export const programCommand = z
  .strictObject({
    action: z.enum(["save", "publish", "pause", "resume"]),
    expectedRevision: z.number().int().nonnegative(),
    terms: cashbackTerms.optional(),
  })
  .superRefine((value, context) => {
    if ((value.action === "save" || value.action === "publish") && !value.terms)
      context.addIssue({ code: "custom", path: ["terms"], message: "Укажите условия программы" });
  });

export function readProgram(storage: DurableObjectStorage): CashbackProgram {
  const row = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='cashback_program'")
    .toArray()[0];
  return row
    ? cashbackProgram.parse(JSON.parse(row.value))
    : { revision: 0, status: "draft", draft: null, published: null };
}

// Called inside executeCommand: conditions, audit and command result commit together.
export function writeProgram(
  storage: DurableObjectStorage,
  input: z.infer<typeof programCommand>,
  actor: string,
): CashbackProgram {
  const previous = readProgram(storage);
  if (previous.revision !== input.expectedRevision)
    throw new ApiError("VERSION_CONFLICT", "Условия изменились. Проверьте расчёт", previous);
  const next: CashbackProgram = { ...previous, revision: previous.revision + 1 };
  if (input.action === "save") next.draft = cashbackTerms.parse(input.terms);
  if (input.action === "publish") {
    next.publishedRevision = next.revision;
    next.published = cashbackTerms.parse(input.terms);
    next.draft = null;
    next.status = "active";
  }
  if (input.action === "pause" || input.action === "resume") {
    if (!previous.published || previous.status !== (input.action === "pause" ? "active" : "paused"))
      throw new ApiError("VALIDATION", "Проверьте статус программы");
    next.status = input.action === "pause" ? "paused" : "active";
    next.publishedRevision = next.revision;
  }
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES('cashback_program',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    JSON.stringify(next),
  );
  // A settings-backed append-only audit avoids coupling program edits to customer financial records.
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES(?,?)",
    `cashback_program_audit:${next.revision}`,
    JSON.stringify({
      revision: next.revision,
      action: input.action,
      actor,
      createdAt: Date.now(),
      previous,
      current: next,
    }),
  );
  return next;
}
