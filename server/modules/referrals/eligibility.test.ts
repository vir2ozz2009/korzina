import { expect, it } from "vitest";
import { snapshot } from "../../testing/orders";
import { catalogSql } from "../catalog/testing";
import { accept, buyer, fixture, shop } from "./testing";

it("R04: existing orders reject, cancelled orders allow and guest history is merged before eligibility", async () => {
  const { token } = await fixture();
  const existing = await buyer(77101);
  await catalogSql(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES('telegram:77101',1,'placed','unpaid',?)",
    JSON.stringify(snapshot),
  );
  expect((await accept(token, existing)).status).toBe(400);
  await catalogSql("UPDATE orders SET status='cancelled' WHERE customer='telegram:77101'");
  expect((await accept(token, existing)).status).toBe(200);
  const { runInDurableObject } = await import("cloudflare:test");
  const { catalogStub } = await import("../catalog/testing");
  const { mergeBuyer } = await import("../buyer/merge");
  const merged = await buyer(77102);
  await catalogSql(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES('guest:merge134',1,'completed','confirmed',?)",
    JSON.stringify(snapshot),
  );
  await runInDurableObject(catalogStub(), (_instance, ctx) =>
    ctx.storage.transactionSync(() =>
      mergeBuyer(ctx.storage, "guest:merge134", "telegram:77102", {
        id: shop,
        mediaOrigin: "https://demo.korzina.app",
        promotions: true,
      }),
    ),
  );
  expect((await accept(token, merged)).status).toBe(400);
});
