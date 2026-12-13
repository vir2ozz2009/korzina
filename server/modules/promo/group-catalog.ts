import { cartTotals } from "../../../src/shared/cart-totals";
import type { CatalogGroupPromo } from "../../../src/shared/contracts/catalog";
import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { assess, type Candidate, calculatePromo, promoLabel } from "./calculate";

const liveGroupOffer = (now: number) => `p.state='published'
  AND (p.starts_at IS NULL OR p.starts_at<=${Math.trunc(now)})
  AND (p.ends_at IS NULL OR p.ends_at>${Math.trunc(now)})
  AND p.kind='automatic'
  AND NOT EXISTS (SELECT 1 FROM personal_offer_links pl WHERE pl.offer_id=p.id)`;

export const groupOfferJson = (
  now: number,
) => `(SELECT json_group_array(json_object('id',p.id,'terms',json(p.terms),'used',(SELECT COUNT(*) FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL)))
  FROM promo_offers p WHERE ${liveGroupOffer(now)}) AS groupOffers`;

type GroupOffer = { id: string; terms: PromoTerms; used?: number };
export type BundleComponent = {
  variantId: string;
  productId: string;
  categoryId: string | null;
  name: string;
  unit: string;
  stock: number | null;
  priceMinor: number;
};

export function bundleComponents(storage: DurableObjectStorage, offers: GroupOffer[], now: number) {
  const ids = new Set(
    offers.flatMap(({ terms }) =>
      terms.group?.type === "bundle" ? terms.group.components.map(({ variantId }) => variantId) : [],
    ),
  );
  if (!ids.size) return new Map<string, BundleComponent>();
  return new Map(
    storage.sql
      .exec<BundleComponent>(
        `SELECT v.id AS variantId,v.product_id AS productId,p.category_id AS categoryId,p.name,v.name AS unit,v.stock,
      CASE WHEN (v.promo_starts_at IS NULL OR v.promo_starts_at<=?) AND (v.promo_ends_at IS NULL OR v.promo_ends_at>?)
        THEN v.price_minor ELSE COALESCE(v.old_price_minor,v.price_minor) END AS priceMinor
      FROM variants v JOIN products p ON p.id=v.product_id
      WHERE v.id IN (SELECT value FROM json_each(?)) AND v.visible AND v.product_available AND NOT v.product_paused
      AND v.sale_pause IS NULL AND (v.stock IS NULL OR v.stock>0)`,
        now,
        now,
        JSON.stringify([...ids]),
      )
      .toArray()
      .map((row) => [row.variantId, row]),
  );
}

// The product query embeds the same batch of components to retain its three-SQL budget.
export const bundlePartsJson = (now: number) => `(SELECT json_group_array(json_object(
  'variantId',v.id,'productId',v.product_id,'categoryId',p.category_id,'name',p.name,'unit',v.name,
  'stock',v.stock,'priceMinor',CASE WHEN (v.promo_starts_at IS NULL OR v.promo_starts_at<=${Math.trunc(now)})
    AND (v.promo_ends_at IS NULL OR v.promo_ends_at>${Math.trunc(now)}) THEN v.price_minor
    ELSE COALESCE(v.old_price_minor,v.price_minor) END))
  FROM variants v JOIN products p ON p.id=v.product_id
  WHERE v.id IN (SELECT json_extract(c.value,'$.variantId') FROM promo_offers po,
    json_each(po.terms,'$.group.components') c WHERE po.kind='automatic' AND po.state='published')
  AND v.visible AND v.product_available AND NOT v.product_paused AND v.sale_pause IS NULL
  AND (v.stock IS NULL OR v.stock>0)) AS bundleParts`;

export function catalogGroupPromos(
  storage: DurableObjectStorage,
  data: string,
  now: number,
  currency: string,
  embeddedParts?: BundleComponent[],
) {
  const rows = JSON.parse(data) as GroupOffer[];
  const eligible = rows.filter(
    ({ terms, used }) =>
      !terms.confirmed &&
      !terms.purchase &&
      !terms.personalLimit &&
      (!terms.totalLimit || (used ?? 0) < terms.totalLimit),
  );
  const candidates: Candidate[] = eligible.map(({ id, terms, used }) => ({
    id,
    terms,
    used: used ?? 0,
    revision: 0,
    personalUsed: 0,
    status: "active",
  }));
  const buyer = { confirmed: false, completed: 0, exactUsed: false };
  const components = embeddedParts
    ? new Map(embeddedParts.map((p) => [p.variantId, p]))
    : bundleComponents(storage, eligible, now);
  const bundles = new Map<string, CatalogGroupPromo>();
  for (const candidate of candidates) {
    const { id, terms } = candidate;
    const group = terms.group;
    if (group?.type !== "bundle" || !group.components.length) continue;
    const parts = group.components.flatMap(({ variantId, quantity }) => {
      const row = components.get(variantId);
      return row && (row.stock ?? 999) >= quantity ? [{ ...row, image: null, available: true, quantity }] : [];
    });
    if (parts.length !== group.components.length || assess(candidate, parts, buyer).reason) continue;
    const cart = { revision: 0, currency, ...cartTotals(parts) };
    const price = (all: Candidate[]) =>
      calculatePromo(cart, all, buyer, (terms) => promoLabel(terms, String)).totalMinor;
    const comparisonMinor = price(candidates.filter((c) => c.id !== id));
    const priceMinor = price(candidates);
    bundles.set(id, {
      type: "bundle",
      id,
      name: terms.name,
      priceMinor,
      comparisonMinor,
      betterAutomatic: priceMinor === comparisonMinor && comparisonMinor < cart.totalMinor,
      limit: group.limit === null ? undefined : (group.limit ?? 1),
      components: parts.map(({ variantId, name, unit, quantity }) => ({ variantId, name, unit, quantity })),
    });
  }
  return (
    variant: { id: string; stock: number | null; available: boolean },
    productId: string,
    categoryId?: string | null,
  ) => {
    if (!variant.available) return;
    const applicable = eligible
      .toSorted((a, b) => a.id.localeCompare(b.id))
      .flatMap(({ id, terms }): CatalogGroupPromo[] => {
        const { group, scope } = terms;
        if (group?.type === "gift" && (variant.stock ?? 999) >= group.buy + group.gift) {
          const match =
            scope.type === "all" ||
            scope.ids.includes(
              (scope.type === "categories" ? categoryId : scope.type === "products" ? productId : variant.id) ?? "",
            );
          return match ? [{ type: "gift", id, buy: group.buy, gift: group.gift }] : [];
        }
        const bundle = bundles.get(id);
        return bundle?.type === "bundle" && bundle.components.some(({ variantId }) => variantId === variant.id)
          ? [bundle]
          : [];
      });
    return applicable.length ? applicable : undefined;
  };
}
