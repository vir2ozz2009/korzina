import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { fulfillmentSettingsInput } from "../../../src/shared/contracts/receiving";
import { setupPlatform } from "../../testing/platform";
import { catalogSql, catalogStub } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";
import { checkFulfillment, readFulfillment, resolveFulfillment } from "./service";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});
const geometry = { type: "radius", center: { lat: 10, lon: 100 }, radiusMeters: 100 };
const fixed = (feeMinor: number) => ({ kind: "fixed", feeMinor });
const settings = (tariffs: object[], defaultTariff?: object) =>
  JSON.stringify({
    delivery: {
      mode: "map",
      payee: "courier",
      defaultTariff,
      zones: tariffs.map((tariff, index) => ({ id: String(index), geometry, tariff })),
    },
    requiredDetails: [],
  });

it("П-15: default wins; otherwise frequency then highest known amount; no geometry affects eligibility", () => {
  for (const [source, expected] of [
    [settings([fixed(300), fixed(900)], fixed(100)), 100],
    [settings([fixed(300), fixed(300), fixed(900)]), 300],
    [settings([fixed(300), fixed(900)]), 900],
    [settings([{ kind: "after_order" }, { kind: "free" }]), 0],
  ] as const) {
    const resolved = resolveFulfillment(source, false);
    expect(checkFulfillment(resolved, { mode: "delivery", address: "За морем" })).toMatchObject({
      available: true,
      payee: "courier",
      feeMinor: expected,
    });
    expect(
      checkFulfillment(resolved, {
        mode: "delivery",
        address: "Другая страна",
        point: { lat: -50, lon: -120 },
        districtId: "old",
      }),
    ).toMatchObject({ available: true, feeMinor: expected });
  }
});

it("П-16: transition archives exact original and is compatible with old text reader; later settings survive reread", async () => {
  const original = settings([fixed(300), fixed(900)]);
  await catalogSql("UPDATE settings SET value=? WHERE key='fulfillment'", original);
  await runInDurableObject(catalogStub(), (_shop, { storage }) => {
    expect(readFulfillment(storage).delivery).toMatchObject({ mode: "text", tariff: { kind: "fixed", feeMinor: 900 } });
    const source = storage.sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='fulfillment_before_unified'")
      .one().value;
    expect(source).toBe(original);
    const current = storage.sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='fulfillment'")
      .one().value;
    expect(fulfillmentSettingsInput.parse(JSON.parse(current)).delivery).toMatchObject({ mode: "text" });
    storage.sql.exec(
      "UPDATE settings SET value=? WHERE key='fulfillment'",
      JSON.stringify({ delivery: { mode: "text", payee: "shop", tariff: fixed(1200) } }),
    );
    expect(readFulfillment(storage).delivery).toMatchObject({ mode: "text", tariff: { feeMinor: 1200 } });
    expect(
      storage.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key='fulfillment_before_unified'").one()
        .value,
    ).toBe(original);
  });
});
