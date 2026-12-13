import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { RequestMetrics } from "../../metrics";
import { snapshot } from "../../testing/orders";
import { setupPlatform } from "../../testing/platform";
import { catalogStub } from "../catalog/testing";
import { buyerOrdersPage } from "./buyer-orders";

beforeAll(setupPlatform);
it.each([1, 40])("Р5-Д1: %i заказов — миниатюры из snapshot, прежние SQL и rows-read", async (count) => {
  await runInDurableObject(catalogStub(), (_, { storage }) => {
    const subject = `budget-orders-${count}`;
    for (let i = 0; i < count; i++)
      storage.sql.exec(
        "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,'placed','unpaid',?)",
        subject,
        i,
        JSON.stringify({ ...snapshot, lines: Array.from({ length: 8 }, () => snapshot.lines[0]) }),
      );
    // Baseline list SELECT at c42082c, before adding snapshot images. Same rows/page.
    const baseline = new RequestMetrics();
    baseline
      .storage(storage)
      .sql.exec(
        `SELECT number,created_at,status,json_extract(snapshot,'$.time') AS time,
       json_extract(snapshot,'$.totalMinor') AS total,json_extract(snapshot,'$.currency') AS currency,
       json_extract(snapshot,'$.receiving.mode') AS method FROM orders
       WHERE customer=? AND status IN ('placed','accepted','handed','ready') ORDER BY number DESC LIMIT 21`,
        subject,
      )
      .toArray();
    const measured = new RequestMetrics();
    const result = buyerOrdersPage(measured.storage(storage), subject, "active");
    expect(result.orders).toHaveLength(Math.min(count, 20));
    expect(result.orders[0]).toMatchObject({
      images: [snapshot.lines[0].image, snapshot.lines[0].image, snapshot.lines[0].image],
      lineCount: 8,
    });
    expect(measured.snapshot()).toMatchObject({ sql: 1, rowsRead: baseline.snapshot().rowsRead, rowsWritten: 0 });
  });
});
