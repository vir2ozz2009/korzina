import { expect, it } from "vitest";
import { personalOfferInput } from "./personal-offer";

it("accepts a one-time automatic percentage with explicit terms", () => {
  const input = {
    recipientId: "abc",
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: "2026-12-05",
  };
  expect(personalOfferInput.safeParse(input).success).toBe(true);
});

it("rejects zero, excessive percent, empty scopes and incompatible permanent offers", () => {
  const input = {
    recipientId: "abc",
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: "2026-12-05",
  };
  for (const patch of [
    { discount: { type: "percent", value: 0 } },
    { discount: { type: "percent", value: 10001 } },
    { scope: { type: "products", ids: [] } },
    { goal: "permanent", kind: "code" },
    { goal: "permanent", discount: { type: "fixed", value: 1000 } },
  ])
    expect(personalOfferInput.safeParse({ ...input, ...patch }).success).toBe(false);
});
