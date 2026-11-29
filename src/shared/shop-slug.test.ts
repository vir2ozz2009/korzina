import { expect, it } from "vitest";
import { shopSlugError } from "./shop-slug";

it("reserves the production platform hostname", () => {
  expect(shopSlugError("prod")).toBe("SLUG_RESERVED");
  expect(shopSlugError("my-shop")).toBeUndefined();
});
