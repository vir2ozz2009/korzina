import { defaultParseSearch } from "@tanstack/react-router";
import { expect, it } from "vitest";
import { shopRoutes } from "./shop-routes";

const order = shopRoutes.find((route) => "path" in route.options && route.options.path === "/orders/$number");
const validate = order?.options.validateSearch as (input: Record<string, unknown>) => { repeat?: "1" };

it("keeps the repeat command parsed from a direct reminder URL", () => {
  expect(validate(defaultParseSearch("?shop=training-131-23c817fd&repeat=1"))).toEqual({ repeat: "1" });
  expect(validate({ repeat: "1" })).toEqual({ repeat: "1" });
});

it("opens an ordinary order for missing or unsupported repeat commands", () => {
  for (const search of ["", "?repeat=0", "?repeat=2", "?repeat=true", "?repeat=01", "?repeat=all"]) {
    expect(validate(defaultParseSearch(search)).repeat).toBeUndefined();
  }
});
