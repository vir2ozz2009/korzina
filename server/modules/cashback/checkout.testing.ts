import { beforeAll, beforeEach, expect } from "vitest";
import { customerCookie } from "../../auth/cookies";
import { setupPlatform } from "../../testing/platform";
import { prepareCustomer } from "../auth/service";
import { catalogSql } from "../catalog/testing";
import { buy, setupCheckout } from "../checkout/testing";

beforeAll(setupPlatform);
beforeEach(async () => {
  await setupCheckout();
  await catalogSql("UPDATE catalog_state SET currency='RUB'");
  await catalogSql("UPDATE variants SET price_minor=100000,old_price_minor=NULL,stock=100 WHERE id='sku-01'");
  await catalogSql(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('cashback_program',?)",
    JSON.stringify({
      revision: 1,
      publishedRevision: 1,
      status: "active",
      draft: null,
      published: { rateBps: 500, limitBps: 2000 },
    }),
  );
});
export async function buyer(balance = 20000) {
  const prepared = await prepareCustomer(`telegram:${Math.floor(Math.random() * 1e10)}`, "telegram");
  const subject = prepared.session.subject;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    prepared.tokenHash,
    subject,
    prepared.session.expiresAt,
  );
  await catalogSql(
    "INSERT INTO cashback_accounts(customer,currency,available_minor) VALUES(?,'RUB',?)",
    subject,
    balance,
  );
  const cookie = `${customerCookie("korzina-demo-lavka")}=${prepared.token}`;
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 }, cookie)).status).toBe(200);
  expect(
    (await buy("receiving", { receiving: { mode: "pickup" }, expectedRevision: 1, complete: true }, cookie)).status,
  ).toBe(200);
  return { subject, cookie };
}
