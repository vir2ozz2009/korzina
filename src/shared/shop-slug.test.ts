import { expect, it } from "vitest";
import { shopSlugError } from "./shop-slug";

it("reserves the production platform hostname", () => {
  expect(shopSlugError("prod")).toBe("SLUG_RESERVED");
  expect(shopSlugError("my-shop")).toBeUndefined();
});

it("reserves the stable control and media hostnames", () => {
  expect(shopSlugError("console")).toBe("SLUG_RESERVED");
  expect(shopSlugError("media")).toBe("SLUG_RESERVED");
});
