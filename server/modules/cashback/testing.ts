import type { CashbackSnapshot, CashbackUnit } from "../../../src/shared/contracts/cashback";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { snapshot as base } from "../../testing/orders";
import { reserveCashback } from "./ledger";

export const customer = "telegram:912345";
export function cashbackFixture(
  storage: DurableObjectStorage,
  number: number,
  goods = 100000,
  spend = 0,
  variantId = "sku",
  currency = "RUB",
  units?: CashbackUnit[],
): OrderSnapshot {
  const cashback: CashbackSnapshot = {
    programRevision: 1,
    rateBps: 500,
    limitBps: 10000,
    mode: spend ? "spend" : "earn",
    spendMinor: spend,
    earnMinor: spend ? 0 : 5000,
    units: units ?? [
      {
        id: `${variantId}:0`,
        variantId,
        unitIndex: 0,
        goodsMinor: goods,
        spendMinor: spend,
        moneyMinor: goods - spend,
        eligible: true,
      },
    ],
  };
  const order: OrderSnapshot = {
    ...base,
    currency,
    telegramLinked: true,
    cashback,
    lines: units?.map((unit) => ({
      ...base.lines[0],
      variantId: unit.variantId,
      priceMinor: unit.goodsMinor,
      totalMinor: unit.moneyMinor,
    })) ?? [{ ...base.lines[0], variantId, priceMinor: goods, totalMinor: goods - spend }],
    itemsMinor: goods - spend,
    totalMinor: goods - spend,
  };
  storage.sql.exec(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,'placed','unpaid',?)",
    number,
    customer,
    Date.now(),
    JSON.stringify(order),
  );
  reserveCashback(storage, customer, number, cashback, currency);
  return order;
}
export const paidFinance = (paidMinor: number) => ({ paidMinor, returnedMinor: 0, waivedMinor: 0, debtOpened: false });
