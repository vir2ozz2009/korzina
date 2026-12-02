import type { Candidate } from "./calculate";

export const offerRank = (offer: Candidate) =>
  offer.terms.kind === "code" ? 3 : !offer.personal ? 0 : offer.personal.goal === "permanent" ? 1 : 2;

export function tieBreak(a: Candidate, b: Candidate) {
  const priority = offerRank(a) - offerRank(b);
  if (priority) return priority;
  if (offerRank(a) === 2 && a.personal && b.personal) {
    const expiry =
      (a.personal.expiresAt ?? Number.MAX_SAFE_INTEGER) - (b.personal.expiresAt ?? Number.MAX_SAFE_INTEGER);
    if (expiry) return expiry;
    const issued = a.personal.issuedAt - b.personal.issuedAt;
    if (issued) return issued;
  }
  return a.id.localeCompare(b.id);
}
