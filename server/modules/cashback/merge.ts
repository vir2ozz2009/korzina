import { ApiError } from "../../../src/shared/errors";
import { addMinor } from "../../../src/shared/money";
import { readCashbackAccount, saveCashbackAccount } from "./ledger";

// A verified merge transfers financial identities, never matches people by phone or username.
export function mergeCashback(storage: DurableObjectStorage, source: string, target: string) {
  const row = storage.sql
    .exec<{ currency: string }>("SELECT currency FROM cashback_accounts WHERE customer=?", source)
    .toArray()[0];
  if (row) {
    if (!/^telegram:\d+$/u.test(target)) throw new ApiError("FORBIDDEN", "Нужна подтверждённая личность");
    const from = readCashbackAccount(storage, source, row.currency);
    const to = readCashbackAccount(storage, target, row.currency);
    saveCashbackAccount(storage, target, {
      currency: row.currency,
      availableMinor: addMinor(from.availableMinor, to.availableMinor),
      reservedMinor: addMinor(from.reservedMinor, to.reservedMinor),
      correctionMinor: addMinor(from.correctionMinor, to.correctionMinor),
      revision: Math.max(from.revision, to.revision),
    });
    storage.sql.exec("DELETE FROM cashback_accounts WHERE customer=?", source);
  }
  storage.sql.exec("UPDATE cashback_orders SET customer=? WHERE customer=?", target, source);
  storage.sql.exec("UPDATE cashback_events SET customer=? WHERE customer=?", target, source);
}
