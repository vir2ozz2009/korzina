import { afterEach, expect, it } from "vitest";
import { clearCustomerSources, rememberCustomerSource, takeCustomerSource } from "./customer-navigation";

afterEach(clearCustomerSources);
it("returns the source order and its scroll once, without putting it into the customer URL", () => {
  rememberCustomerSource("/seller/customers/opaque", "/seller/orders/123?store=test2", 320);
  expect(takeCustomerSource("/seller/customers/opaque")).toEqual({ href: "/seller/orders/123?store=test2", top: 320 });
  expect(takeCustomerSource("/seller/customers/opaque")).toBeUndefined();
});
it("clears sources on account or seller-tab changes", () => {
  rememberCustomerSource("/seller/customers/opaque", "/seller/orders/123?store=test2", 0);
  clearCustomerSources();
  expect(takeCustomerSource("/seller/customers/opaque")).toBeUndefined();
});
