import type { z } from "zod";
import { type ReferralProgram, referralCommand, referralTerms } from "../../../src/shared/contracts/referrals";
import { ApiError } from "../../../src/shared/errors";

export { referralCommand };
export function readReferralProgram(storage: DurableObjectStorage): ReferralProgram {
  const row = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='referral_program'")
    .toArray()[0];
  return row ? JSON.parse(row.value) : { version: 0, active: false, terms: null };
}
export function writeReferralProgram(
  storage: DurableObjectStorage,
  input: z.infer<typeof referralCommand>,
  actor: string,
) {
  const previous = readReferralProgram(storage);
  if (previous.version !== input.expectedVersion)
    throw new ApiError("VERSION_CONFLICT", "Условия изменились. Проверьте условия ещё раз", previous);
  const terms = input.action === "save" ? referralTerms.parse(input.terms) : previous.terms;
  if (!terms) throw new ApiError("VALIDATION", "Укажите обе суммы");
  const next = {
    version: previous.version + 1,
    active: input.action === "pause" ? false : input.action === "resume" || !previous.terms ? true : previous.active,
    terms,
  };
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES('referral_program',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    JSON.stringify(next),
  );
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES(?,?)",
    `referral_audit:${next.version}`,
    JSON.stringify({ previous, current: next, actor, at: Date.now() }),
  );
  return next;
}
