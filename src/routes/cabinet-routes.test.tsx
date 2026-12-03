import { expect, it } from "vitest";
import { sellerRoutes } from "./cabinet-routes";

const order = sellerRoutes.find((route) => "path" in route.options && route.options.path === "/seller/orders/$number");
const validate = order?.options.validateSearch as (input: Record<string, unknown>) => { back?: string };

it("keeps the referral history as the order return destination, including shop scope", () => {
  const back = "/seller/referrals?shop=training-131-23c817fd&store=training-131-23c817fd";
  expect(validate({ store: "training-131-23c817fd", back }).back).toBe(back);
  expect(validate({ back: "/seller/referrals" }).back).toBe("/seller/referrals");
});

it("does not allow external or unrelated destinations as referral returns", () => {
  for (const back of [
    "https://example.com/seller/referrals",
    "//example.com/seller/referrals",
    "/seller/referrals-other",
    "/seller/referrals/other",
    "/profile/referrals",
  ]) {
    expect(validate({ back }).back).toBeUndefined();
  }
  const back = "/seller/orders?store=test2&tab=completed";
  expect(validate({ back }).back).toBe(back);
});
