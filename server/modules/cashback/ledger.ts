import type { CashbackAccount, CashbackSnapshot } from "../../../src/shared/contracts/cashback";
import { ApiError } from "../../../src/shared/errors";
import { addMinor, subtractMinor } from "../../../src/shared/money";
import { encodeCashbackJson } from "./encoding";
import { type CashbackOrderState, cashbackSummary, readCashbackOrder } from "./state";

export function readCashbackAccount(
  storage: DurableObjectStorage,
  customer: string,
  currency: string,
): CashbackAccount {
  const row = storage.sql
    .exec<CashbackAccount>(
      "SELECT currency,available_minor AS availableMinor,reserved_minor AS reservedMinor,correction_minor AS correctionMinor,revision FROM cashback_accounts WHERE customer=?",
      customer,
    )
    .toArray()[0];
  if (row && row.currency !== currency) throw new ApiError("VALIDATION", "Валюта бонусного счёта уже зафиксирована");
  return row ?? { currency, availableMinor: 0, reservedMinor: 0, correctionMinor: 0, revision: 0 };
}
export function saveCashbackAccount(storage: DurableObjectStorage, customer: string, account: CashbackAccount) {
  storage.sql.exec(
    `INSERT INTO cashback_accounts(customer,currency,available_minor,reserved_minor,correction_minor,revision)
    VALUES(?,?,?,?,?,?) ON CONFLICT(customer) DO UPDATE SET available_minor=excluded.available_minor,
    reserved_minor=excluded.reserved_minor,correction_minor=excluded.correction_minor,revision=excluded.revision`,
    customer,
    account.currency,
    account.availableMinor,
    account.reservedMinor,
    account.correctionMinor,
    ++account.revision,
  );
}
export function cashbackEvent(
  storage: DurableObjectStorage,
  customer: string,
  number: number,
  state: CashbackOrderState,
  kind: string,
  amount: number,
  correction = 0,
  reason = kind,
) {
  storage.sql.exec(
    `INSERT INTO cashback_events(customer,order_number,event_key,created_at,kind,amount_minor,correction_minor,reason)
    VALUES(?,?,?,?,?,?,?,?)`,
    customer,
    number,
    `cashback:${number}:${++state.sequence}`,
    Date.now(),
    kind,
    amount,
    correction,
    reason,
  );
}

// Called only inside the checkout transaction, after inserting the order. The durable financial row is the replay fence.
export function reserveCashback(
  storage: DurableObjectStorage,
  customer: string,
  number: number,
  snapshot: CashbackSnapshot,
  currency: string,
) {
  const saved = readCashbackOrder(storage, number);
  if (saved) {
    if (saved.customer !== customer || JSON.stringify(saved.state.original.units) !== JSON.stringify(snapshot.units))
      throw new ApiError("IDEMPOTENCY_CONFLICT", "Бонусный снимок заказа уже зафиксирован");
    cashbackSummary(snapshot, saved.state);
    return;
  }
  if (!/^telegram:\d+$/u.test(customer)) throw new ApiError("FORBIDDEN", "Войдите через Telegram");
  if (
    new Set(snapshot.units.map(({ id }) => id)).size !== snapshot.units.length ||
    addMinor(...snapshot.units.map(({ spendMinor }) => spendMinor)) !== snapshot.spendMinor ||
    snapshot.units.some((unit) => addMinor(unit.spendMinor, unit.moneyMinor) !== unit.goodsMinor)
  )
    throw new ApiError("VALIDATION", "Некорректные доли кэшбэка");
  const account = readCashbackAccount(storage, customer, currency);
  if (snapshot.spendMinor > account.availableMinor) throw new ApiError("QUOTE_CHANGED", "Доступный кэшбэк изменился");
  const state: CashbackOrderState = {
    original: structuredClone(snapshot),
    reserved: snapshot.spendMinor,
    spent: 0,
    restored: 0,
    target: 0,
    reduced: 0,
    pending: 0,
    withheld: 0,
    sequence: 0,
    removed: [],
    bonusReturned: [],
    refunds: {},
  };
  if (snapshot.spendMinor) {
    account.availableMinor = subtractMinor(account.availableMinor, snapshot.spendMinor);
    account.reservedMinor = addMinor(account.reservedMinor, snapshot.spendMinor);
    cashbackEvent(storage, customer, number, state, "reserved", snapshot.spendMinor);
    saveCashbackAccount(storage, customer, account);
  }
  storage.sql.exec(
    "INSERT INTO cashback_orders(number,customer,state) VALUES(?,?,?)",
    number,
    customer,
    encodeCashbackJson(state),
  );
  cashbackSummary(snapshot, state);
}

export function cashbackHistory(storage: DurableObjectStorage, customer: string, cursor?: string) {
  const match = cursor?.match(/^(\d+)\.(\d+)$/u);
  if (cursor && (!match || !Number.isSafeInteger(Number(match[1])) || !Number.isSafeInteger(Number(match[2]))))
    throw new ApiError("VALIDATION", "Страница истории недоступна");
  const rows = storage.sql
    .exec<{
      id: number;
      orderNumber: number;
      createdAt: number;
      kind: string;
      amountMinor: number;
      correctionMinor: number;
      reason: string;
    }>(
      `SELECT id,order_number AS orderNumber,created_at AS createdAt,kind,amount_minor AS amountMinor,correction_minor AS correctionMinor,reason
    FROM cashback_events WHERE customer=? ${match ? "AND (created_at,id)<(?,?)" : ""} ORDER BY created_at DESC,id DESC LIMIT 11`,
      customer,
      ...(match ? [Number(match[1]), Number(match[2])] : []),
    )
    .toArray();
  const history = rows.slice(0, 10);
  const last = history.at(-1);
  return { history, cursor: rows.length > 10 && last ? `${last.createdAt}.${last.id}` : null };
}
