import type { Page } from "@playwright/test";
import type { SellerOrder } from "../src/shared/contracts/seller-order";
import { r6Detail, r6Now, r6Packing, r6Page } from "./r6-data";
import { cabinetFixture } from "./workday-fixture";

export { r6Detail } from "./r6-data";
export async function r6Fixture(page: Page) {
  await page.clock.setFixedTime(r6Now);
  await cabinetFixture(page);
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        telegramId: "r6-account",
        shops: [],
        current: {
          id: "r6",
          slug: "test2",
          name: "Учебный магазин",
          status: "active",
          role: "owner",
          timeZone: "UTC",
          permissions: ["orders", "assembly", "payments", "chat"],
          storefrontUrl: "http://localhost/?shop=test2",
        },
      },
    }),
  );
  let revision = 1,
    detail = structuredClone(r6Detail),
    listCalls = 0,
    packingCalls = 0;
  await page.route(/\/api\/seller\/orders(?:\?|$)/, (route) => {
    listCalls++;
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: r6Page(query.get("focus") ?? undefined, !!query.get("cursor"), revision) });
  });
  await page.route(/\/api\/seller\/orders\/128(?:\?|$)/, (route) => route.fulfill({ json: detail }));
  await page.route(/\/api\/seller\/orders\/128\/transition(?:\?|$)/, (route) => {
    const command = route.request().postDataJSON();
    if (command.action === "setLinePacked")
      detail = {
        ...detail,
        revision: ++revision,
        packed: command.packed ? [...detail.packed, command.line] : detail.packed.filter((key) => key !== command.line),
      };
    return route.fulfill({ json: detail });
  });
  await page.route(/\/api\/seller\/orders\/packing(?:\?|$)/, (route) => {
    packingCalls++;
    return route.fulfill({ json: { ...r6Packing, rev: revision } });
  });
  await page.route(/\/api\/seller\/orders\/calendar(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        rev: revision,
        version: "r6",
        month: "2026-12",
        today: "2026-12-14",
        counts: { "2026-12-14": 5, "2026-12-15": 3, "2026-12-16": 2, "2026-12-17": 0 },
      },
    }),
  );
  return {
    get listCalls() {
      return listCalls;
    },
    get packingCalls() {
      return packingCalls;
    },
    setDetail(next: SellerOrder) {
      detail = next;
    },
    bump() {
      revision++;
    },
  };
}
