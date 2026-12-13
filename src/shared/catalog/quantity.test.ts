import { expect, it } from "vitest";
import { quantityState } from "./quantity";

it("П-04: свободный остаток учитывает своё количество; неизвестный stock и пределы не выдумывают остаток", () => {
  const v = { available: true, stock: 100 };
  expect(quantityState(v, 94).reason).toBe("");
  expect(quantityState(v, 95).reason).toBe("Осталось 5");
  expect(quantityState(v, 99).reason).toBe("Осталось 1");
  expect(quantityState(v, 100).reason).toBe("Больше нет");
  expect(quantityState({ ...v, stock: null }, 999).reason).toBe("Не больше 999 шт.");
  expect(quantityState({ ...v, stock: null }, 2).reason).toBe("");
  expect(quantityState(v, 0, 50)).toEqual({ max: 0, reason: "Не больше 50 товаров" });
  expect(quantityState(v, 1, 50).max).toBe(100);
});
