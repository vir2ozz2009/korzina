import { expect, it } from "vitest";
import type { CashbackUnit } from "../../../src/shared/contracts/cashback";
import { decodeCashbackJson, encodeCashbackJson } from "./encoding";

it("50×999 исходных долей помещаются в durable JSON без изменения публичного снимка", () => {
  const units = Array.from({ length: 50 }, (_, row) =>
    Array.from({ length: 999 }, (_, unitIndex) => ({
      id: `variant-${row}:${unitIndex}`,
      variantId: `variant-${row}`,
      unitIndex,
      goodsMinor: 10000,
      spendMinor: unitIndex < 500 ? 2000 : 1999,
      moneyMinor: unitIndex < 500 ? 8000 : 8001,
      eligible: true,
    })),
  ).flat();
  const snapshot = { original: { units }, refunds: { ids: ["variant-1:0"] } };
  const encoded = encodeCashbackJson(snapshot);
  expect(new TextEncoder().encode(encoded).length).toBeLessThan(10000);
  expect(decodeCashbackJson<typeof snapshot>(encoded)).toEqual(snapshot);
  expect(snapshot.original.units).toHaveLength(49950);
});
it("читает старый JSON и сохраняет пользовательские ID и посторонние promo units", () => {
  const units: CashbackUnit[] = Array.from({ length: 5 }, (_, unitIndex) => ({
    id: `custom/${unitIndex}`,
    variantId: "sku",
    unitIndex,
    goodsMinor: 5,
    spendMinor: 2,
    moneyMinor: 3,
    eligible: true,
  }));
  const snapshot = { cashback: { units }, promotion: { units: [{ quantity: 3, paidMinor: 100 }] } };
  expect(decodeCashbackJson(encodeCashbackJson(snapshot))).toEqual(snapshot);
  expect(decodeCashbackJson(JSON.stringify(snapshot))).toEqual(snapshot);
});

it("сжимает большие множества обработанных ID и сохраняет порядок долей возврата", () => {
  const ids = Array.from({ length: 50 }, (_, row) =>
    Array.from({ length: 999 }, (_, index) => `${"v".repeat(120)}${row}:${index}`),
  ).flat();
  const snapshot = { removed: ids, bonusReturned: ids, refunds: { bucket: { ids: ids.toReversed() } } };
  const encoded = encodeCashbackJson(snapshot);
  expect(new TextEncoder().encode(encoded).length).toBeLessThan(1000000);
  expect(decodeCashbackJson(encoded)).toEqual(snapshot);
});

it("сохраняет отдельные маркеры промогрупп при одинаковых G/S/C и читает старые runs из семи полей", () => {
  const units: CashbackUnit[] = Array.from({ length: 6 }, (_, unitIndex) => ({
    id: `sku:${unitIndex}`,
    variantId: "sku",
    unitIndex,
    goodsMinor: 10000,
    spendMinor: 0,
    moneyMinor: 10000,
    eligible: false,
    ...(unitIndex < 2 ? { promotionGroup: true } : unitIndex < 4 ? { promotionGroup: false } : {}),
  }));
  expect(decodeCashbackJson(encodeCashbackJson({ units }))).toEqual({ units });
  const old = JSON.stringify({
    units: { encoding: "cashback-units-v1", runs: [["sku", 0, 6, 10000, 0, 10000, false]] },
  });
  const decoded = decodeCashbackJson<{ units: CashbackUnit[] }>(old);
  expect(decoded.units).toHaveLength(6);
  expect(decoded.units.every((unit) => !("promotionGroup" in unit))).toBe(true);
});
