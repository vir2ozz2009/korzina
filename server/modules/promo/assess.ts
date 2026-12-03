import type { CartLine } from "../../../src/shared/contracts/cart";
import { addMinor, multiplyMinor } from "../../../src/shared/money";
import type { Buyer, Candidate } from "./calculate";
import { inScope } from "./group-terms";

export function assess(
  candidate: Candidate,
  lines: CartLine[],
  buyer: Buyer,
  baseMinor?: number,
  minimumBaseMinor?: number,
) {
  const { terms, status, used, personalUsed } = candidate;
  if (status !== "active")
    return { reason: status === "ended" ? "expired" : status === "scheduled" ? "scheduled" : "disabled" } as const;
  if (terms.totalLimit && used >= terms.totalLimit) return { reason: "limit" } as const;
  const scoped = lines.filter((line) => inScope(terms, line));
  const eligibleLines = scoped.filter((line) => terms.delivery || terms.group || !line.oldPriceMinor);
  if (!eligibleLines.length) return { reason: scoped.length ? "regular_price" : "scope" } as const;
  if (!buyer.confirmed && (candidate.personal || terms.confirmed || terms.purchase || terms.personalLimit))
    return { reason: "telegram" } as const;
  if (terms.personalLimit && personalUsed >= terms.personalLimit) return { reason: "personal_limit" } as const;
  if (terms.purchase) {
    if (buyer.completed + 1 < terms.purchase.number) return { reason: "purchase_early" } as const;
    if (terms.purchase.mode === "exact") {
      if (buyer.completed + 1 > terms.purchase.number) return { reason: "purchase_passed" } as const;
      if (buyer.exactUsed) return { reason: "purchase_used" } as const;
    }
  }
  const base = baseMinor ?? addMinor(...eligibleLines.map((line) => multiplyMinor(line.priceMinor, line.quantity)));
  const quantity = eligibleLines.reduce((sum, line) => sum + line.quantity, 0);
  if (quantity < (terms.minimumQuantity ?? 0))
    return { reason: "quantity", missingQuantity: (terms.minimumQuantity ?? 0) - quantity } as const;
  const minimumBase =
    minimumBaseMinor ?? baseMinor ?? addMinor(...scoped.map((line) => multiplyMinor(line.priceMinor, line.quantity)));
  if (minimumBase < (terms.minimumMinor ?? 0))
    return { reason: "minimum", missingMinor: (terms.minimumMinor ?? 0) - minimumBase } as const;
  return { base, lines: eligibleLines } as const;
}
