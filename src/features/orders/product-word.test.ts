import { expect, it } from "vitest";
import { productWord } from "./product-word";

it.each([
  [1, "товар"],
  [2, "товара"],
  [5, "товаров"],
  [11, "товаров"],
  [14, "товаров"],
  [21, "товар"],
  [22, "товара"],
  [25, "товаров"],
] as const)("%i %s", (count, word) => {
  expect(productWord(count)).toBe(word);
});
