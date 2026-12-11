import { cartTotals } from "../../../src/shared/cart-totals";
import type { StorefrontBundle } from "../../../src/shared/contracts/storefront-offers";
import { assess, calculatePromo, promoLabel } from "../promo/calculate";
import { promoContext } from "../promo/cart";
import { bundleComponents } from "../promo/group-catalog";
import { documentImage } from "./images";
import { offerCursor, offerOffset, offerVersion } from "./offer-version";
import { mediaJsonSql } from "./queries";

function bundleContext(storage: DurableObjectStorage, promotions: boolean, now: number) {
  const { buyer, candidates } = promoContext(
    storage,
    "",
    false,
    { code: null, alternative: null },
    now,
    false,
    null,
    false,
  );
  const publicCandidates = candidates.filter(
    (c) =>
      promotions &&
      !c.personal &&
      c.terms.kind === "automatic" &&
      !c.terms.confirmed &&
      !c.terms.purchase &&
      !c.terms.personalLimit &&
      c.status === "active" &&
      (!c.terms.totalLimit || c.used < c.terms.totalLimit),
  );
  const bundles = publicCandidates.filter((c) => c.terms.group?.type === "bundle");
  const parts = bundleComponents(storage, bundles, now);
  const eligible = bundles
    .toSorted((a, b) => a.id.localeCompare(b.id))
    .flatMap((candidate) => {
      const group = candidate.terms.group;
      if (group?.type !== "bundle") return [];
      const components = group.components.flatMap((part) => {
        const row = parts.get(part.variantId);
        return row && (row.stock === null || row.stock >= part.quantity)
          ? [{ ...row, image: null, quantity: part.quantity, available: true }]
          : [];
      });
      return components.length === group.components.length && !assess(candidate, components, buyer).reason
        ? [{ candidate, components, group }]
        : [];
    });
  return { buyer, publicCandidates, eligible };
}
export function hasBundles(storage: DurableObjectStorage, promotions: boolean, now = Date.now()) {
  return bundleContext(storage, promotions, now).eligible.length > 0;
}
export function readBundles(storage: DurableObjectStorage, shopId: string, promotions: boolean, cursor?: string) {
  const now = Date.now();
  const version = offerVersion(storage, now);
  const offset = offerOffset(cursor, version.version);
  const { buyer, publicCandidates, eligible } = bundleContext(storage, promotions, now);
  const page = eligible.slice(offset, offset + 16);
  const parts = new Set(page.flatMap((b) => b.components.map((p) => p.variantId)));
  const currency = storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  const photos = new Map(
    storage.sql
      .exec<{ id: string; photo: string | null }>(
        `SELECT v.id,(SELECT ${mediaJsonSql} FROM product_photos pp JOIN media m ON m.id=pp.media_id WHERE pp.product_id=v.product_id AND m.status='attached' AND m.ready=1 ORDER BY (pp.media_id=v.photo_id) DESC,pp.position LIMIT 1) AS photo FROM variants v WHERE v.id IN (SELECT value FROM json_each(?))`,
        JSON.stringify([...parts]),
      )
      .toArray()
      .map((r) => [r.id, r.photo]),
  );
  const items = page.map(({ candidate, components, group }): StorefrontBundle => {
    const cart = { revision: 0, currency, ...cartTotals(components) };
    const price = (all: typeof publicCandidates) =>
      calculatePromo(cart, all, buyer, (terms) => promoLabel(terms, String)).totalMinor;
    const comparisonMinor = price(publicCandidates.filter((c) => c.id !== candidate.id));
    const priceMinor = price(publicCandidates);
    return {
      id: candidate.id,
      revision: candidate.revision,
      name: candidate.terms.name,
      currency,
      priceMinor,
      comparisonMinor,
      betterAutomatic: priceMinor === comparisonMinor && comparisonMinor < cart.totalMinor,
      limit: group.limit === null ? null : (group.limit ?? 1),
      components: components.map((p) => ({
        variantId: p.variantId,
        productId: p.productId,
        name: p.name,
        unit: p.unit,
        quantity: p.quantity,
        image: documentImage(photos.get(p.variantId) ?? null, shopId),
      })),
    };
  });
  return { ...version, items, next: offset + 16 < eligible.length ? offerCursor(offset + 16, version.version) : null };
}
