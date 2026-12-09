import type { Page } from "@playwright/test";
import { shopDateTime } from "../src/shared/datetime";
// Settings tests mock only their own authorised shop. Supply the newly separate
// home reads too, so a failed sales source stays the only failed dependency.
export async function settingsHomeFixture(page: Page) {
  const timeZone = "Asia/Ho_Chi_Minh",
    day = shopDateTime(Date.now(), timeZone).date;
  const values: Record<string, unknown> = {
    "orders/workday": {
      rev: 1,
      version: "settings-home",
      day,
      timeZone,
      count: 0,
      totalMinor: 0,
      currency: "VND",
      debtMinor: 0,
      stages: { placed: 0, accepted: 0, ready: 0, handed: 0 },
      actions: { accept: 0, receipt: 0, payment: 0, overdue: 0 },
      refund: { count: 0, totalMinor: 0, detailsReadyCount: 0, detailsNeededCount: 0, cashCount: 0 },
    },
    "orders/packing": {
      rev: 1,
      day,
      today: day,
      timeZone,
      hasTimes: false,
      todayOrderCount: 0,
      windows: [],
      past: { count: 0, rows: [] },
    },
    "orders/badge": { rev: 1, count: 0 },
    "chat/badge": { count: 0 },
    "catalog/stock-summary": { version: 1, lowStockCount: 0, outOfStockCount: 0 },
  };
  for (const [path, json] of Object.entries(values))
    await page.route(`**/api/seller/${path}?**`, (route) => route.fulfill({ json }));
}
