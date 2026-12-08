import { describe, expect, it } from "vitest";
import { type QuickInput, quickKeys } from "./quick-keys";

const none: QuickInput = {
  lastCompleted: false,
  cashback: undefined,
  favoriteProductPublished: false,
  favorites: 0,
  regular: undefined,
};

describe("HOME-QUICK §2.3", () => {
  it("Т-17: выполненный заказ, кэшбэк, любимый товар и избранное — четыре кнопки по порядку", () => {
    expect(
      quickKeys({
        ...none,
        lastCompleted: true,
        cashback: { status: "active", availableMinor: 120_000 },
        favoriteProductPublished: true,
        favorites: 2,
      }),
    ).toEqual(["repeat", "cashback", "favoriteProduct", "favorites"]);
  });

  it("Т-17: ноль или одна подходящая — ряда нет", () => {
    expect(quickKeys(none)).toEqual([]);
    expect(quickKeys({ ...none, favorites: 3 })).toEqual([]);
  });

  it("Т-18: кэшбэк 0 или пауза, пустое избранное, выключенная регулярность не дают кнопок", () => {
    const base = { ...none, lastCompleted: true, favoriteProductPublished: true };
    expect(
      quickKeys({
        ...base,
        cashback: { status: "active", availableMinor: 0 },
        regular: { enabled: false, active: true },
      }),
    ).toEqual(["repeat", "favoriteProduct"]);
    expect(quickKeys({ ...base, cashback: { status: "paused", availableMinor: 500 } })).toEqual([
      "repeat",
      "favoriteProduct",
    ]);
    expect(quickKeys({ ...base, regular: { enabled: true, active: false } })).toEqual(["repeat", "favoriteProduct"]);
  });

  it("Т-18: включённая регулярность — после избранного", () => {
    expect(quickKeys({ ...none, favorites: 1, regular: { enabled: true, active: true } })).toEqual([
      "favorites",
      "regular",
    ]);
  });
});
