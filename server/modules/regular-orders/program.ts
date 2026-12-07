import type { z } from "zod";
import type { RegularProgram, regularProgramInput } from "../../../src/shared/contracts/regular-orders";
import { ApiError } from "../../../src/shared/errors";

export function regularProgram(storage: DurableObjectStorage): RegularProgram {
  const row = storage.sql
    .exec<{ value: string }>("SELECT value FROM settings WHERE key='regular_program'")
    .toArray()[0];
  return row ? JSON.parse(row.value) : { version: 0, active: false, rateBps: 0 };
}
export function saveRegularProgram(storage: DurableObjectStorage, input: z.infer<typeof regularProgramInput>) {
  const previous = regularProgram(storage);
  if (previous.version !== input.expectedVersion)
    throw new ApiError("VERSION_CONFLICT", "Условия изменились. Обновите страницу");
  if (previous.active === input.active && previous.rateBps === input.rateBps) return previous;
  const next = { active: input.active, rateBps: input.rateBps, version: previous.version + 1 };
  storage.sql.exec(
    "INSERT INTO settings(key,value) VALUES('regular_program',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    JSON.stringify(next),
  );
  if (!next.active)
    storage.sql.exec(
      "UPDATE workday_notice_delivery SET outcome='revoked' WHERE (outcome IS NULL OR outcome='queued') AND event IN (SELECT id FROM workday_notice WHERE kind='regular')",
    );
  return next;
}
