import { beforeAll, expect, it } from "vitest";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { shopCatalogSql } from "../catalog/testing";

beforeAll(setupPlatform);
it("records use and restoration without erasing offer history", async () => {
  const shop = "korzina-demo-test2";
  await shopCatalogSql(
    "INSERT INTO orders(number,customer,created_at,status,payment_status,snapshot) VALUES(?,?,?,?,?,?)",
    [8701, "telegram:8701", 1, "placed", "unpaid", JSON.stringify(snapshot)],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO promo_offers(id,revision,state,kind,code,terms,actor,updated_at) VALUES('consume-personal',1,'published','automatic',NULL,'{}','seller',1)",
    [],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO personal_offer_links(offer_id,customer,goal,issued_at) VALUES('consume-personal','telegram:8701','next',1)",
    [],
    shop,
  );
  await shopCatalogSql(
    "INSERT INTO promo_uses(order_number,offer_id,customer,amount_minor) VALUES(8701,'consume-personal','telegram:8701',1000)",
    [],
    shop,
  );
  await shopCatalogSql("UPDATE promo_uses SET released_at=100 WHERE order_number=8701", [], shop);
  const events = await shopCatalogSql(
    "SELECT event FROM personal_offer_history WHERE offer_id='consume-personal' ORDER BY created_at,event",
    [],
    shop,
  );
  expect(events).toEqual([{ event: "used" }, { event: "restored" }]);
});
