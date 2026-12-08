import { beforeAll, expect, it } from "vitest";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import { assertSqlBudget, type SqlMetrics } from "../../metrics";
import { cookieFrom, getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, shopRequest } from "../catalog/testing";

beforeAll(setupPlatform);

const snapshot: OrderSnapshot = {
  revision: 0,
  currency: "VND",
  lines: [],
  itemsMinor: 0,
  deliveryMinor: 0,
  totalMinor: 0,
  receiving: { mode: "pickup" },
  fulfillment: { mode: "pickup", available: true, pickup: { address: "45 Lê Lợi", hours: "09:00–20:00" } },
  time: null,
  phone: "+84912345679",
  telegramLinked: false,
  payment: "cash",
  paymentStatus: "unpaid",
};

async function buyer(phone: string) {
  const response = await postAuth("/api/auth/contact?shop=lavka", { phone, confirmed: true });
  expect(response.status).toBe(200);
  const Cookie = cookieFrom(response);
  const { subject } = await (await getAuth("/api/auth/session?shop=lavka", { Cookie })).json<{ subject: string }>();
  return { Cookie, subject };
}

type Active = { data: { lastCompleted: { number: number; currency: string } | null; orders: { number: number }[] } };

it("HOME-QUICK Т-19: сводка повтора — последний выполненный по номеру, отменённые и активные пропускаются", async () => {
  const owner = await buyer("+84912345679");
  const stranger = await buyer("+84912345670");
  const insert = async (customer: string, status: string) => {
    const [row] = await catalogSql(
      "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,'paid',?) RETURNING number",
      customer,
      Date.now(),
      status,
      JSON.stringify(snapshot),
    );
    return row.number as number;
  };
  const active = async (Cookie: string) => (await shopRequest("orders/active", { Cookie })).json<Active>();

  expect((await active(owner.Cookie)).data.lastCompleted).toBeNull();

  const completed = await insert(owner.subject, "completed");
  for (let index = 0; index < 21; index += 1) await insert(owner.subject, "cancelled");
  const placed = await insert(owner.subject, "placed");
  await insert(stranger.subject, "completed");

  const first = await shopRequest("orders/active", { Cookie: owner.Cookie });
  const body = await first.json<Active>();
  expect(body.data.lastCompleted).toEqual({ number: completed, currency: "VND" });
  expect(body.data.orders.map(({ number }) => number)).toEqual([placed]);
  assertSqlBudget(JSON.parse(first.headers.get("x-korzina-sql") ?? "null") as SqlMetrics, { rowsWritten: 0 });

  // Completion bumps the buyer revision, so a cached tag gets the new summary.
  const tag = first.headers.get("ETag") ?? "";
  await catalogSql("UPDATE orders SET status='completed' WHERE number=?", placed);
  const changed = await shopRequest("orders/active", { Cookie: owner.Cookie, "If-None-Match": tag });
  expect(changed.status).toBe(200);
  expect((await changed.json<Active>()).data.lastCompleted).toEqual({ number: placed, currency: "VND" });
});
