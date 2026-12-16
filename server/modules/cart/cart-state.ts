import type { CashbackAccount, CashbackProgram, CashbackSelection } from "../../../src/shared/contracts/cashback";
import type { CommandIdentity } from "../../middleware/idempotency";
import { currentProductPhotos } from "../catalog/current-photos";
import { favoriteCartState } from "../favorite-product/cart-context";
import { projectFavoriteProduct } from "../favorite-product/projection";
import { automaticPromoWhere, effectivePrice } from "../promo/cart";
import { type CartSource, reconcileQuote, type SavedQuote, toLine } from "./quote";

type CartState = {
  favorite_program: string | null;
  minimum_minor: number | null;
  cashback_program: string | null;
  cashback_selection: string | null;
  cashback_account: string | null;
  cashback_fulfillment: string | null;
  cashback_receiving: string | null;
  revision: number;
  currency: string;
  lines: string;
  quote: string | null;
  fingerprint: string | null;
  response: string | null;
  has_automatic: number;
  selected_personal_offer: string | null;
  promo_code: string | null;
  promo_alternative: string | null;
};

export function readCartState(
  storage: DurableObjectStorage,
  customer: string,
  source: CartSource,
  variantIds: string[] = [],
  identity?: CommandIdentity,
) {
  const now = source.now ?? Date.now();
  const effective = effectivePrice("v.", !!source.promotions, now);
  const priceWindow = source.promotions
    ? `'nextPriceAt',CASE WHEN v.promo_starts_at>${now} THEN v.promo_starts_at
          WHEN v.promo_ends_at>${now} THEN v.promo_ends_at END,`
    : "";
  const favorite = !!source.favoriteProduct && customer.startsWith("telegram:");
  const cashback = source.cashback && customer.startsWith("telegram:");
  const fulfillmentPrograms = [
    favorite && "fp.value IS NOT NULL",
    customer.startsWith("telegram:") &&
      "(json_type(c.quote,'$.favorite.state')='object' OR json_extract(c.quote,'$.favorite.payable')>json_extract(c.quote,'$.favorite.goodsMinor'))",
    cashback && "EXISTS(SELECT 1 FROM settings WHERE key='cashback_program')",
  ]
    .filter(Boolean)
    .join(" OR ");
  const variantId = variantIds[0] ?? "";
  const batch = variantIds.length > 1;
  const row = storage.sql
    .exec<CartState>(
      `SELECT COALESCE(c.revision,0) AS revision,s.currency,c.quote,i.fingerprint,i.response,c.promo_code,c.promo_alternative,c.selected_personal_offer,
      ${favorite ? "fp.value" : "NULL"} AS favorite_program,
      ${favorite && source.minimumMinor === undefined ? "CASE WHEN fp.value IS NOT NULL THEN (SELECT json_extract(value,'$.minimumMinor') FROM settings WHERE key='purchase_payment') END" : "NULL"} AS minimum_minor,
      ${fulfillmentPrograms && !source.deliveryContext ? `CASE WHEN ${fulfillmentPrograms} THEN (SELECT value FROM settings WHERE key='fulfillment') END` : "NULL"} AS cashback_fulfillment,
      c.receiving AS cashback_receiving,
      ${
        cashback
          ? `(SELECT value FROM settings WHERE key='cashback_program') AS cashback_program,c.cashback_selection,
      (SELECT json_object('availableMinor',available_minor,'reservedMinor',reserved_minor,'correctionMinor',correction_minor,'revision',revision,'currency',currency) FROM cashback_accounts WHERE customer=?) AS cashback_account,`
          : `NULL AS cashback_program,${customer.startsWith("telegram:") ? "c.cashback_selection" : "NULL"} AS cashback_selection,NULL AS cashback_account,`
      }
      ${source.promotions ? `EXISTS(SELECT 1 FROM promo_offers p WHERE ${automaticPromoWhere(Math.trunc(now))} OR (p.kind='code' AND p.state='published' AND EXISTS(SELECT 1 FROM personal_offer_links pl WHERE pl.offer_id=p.id AND pl.customer=c.customer)))` : "0"} AS has_automatic,
      (SELECT json_group_array(json_object(
        'variantId',w.variant_id,'productId',coalesce(a.product_id,p.id),'name',coalesce(a.name,p.name),'unit',coalesce(q.description,v.name),'quantity',w.quantity,
        'offer',CASE WHEN q.id IS NOT NULL AND a.id IS NOT NULL THEN json_object('applicationId',a.id,'offerId',q.id,'description',q.description,'state',CASE WHEN NOT a.open THEN 'closed' WHEN a.offer_id IS NOT q.id OR q.used_order IS NOT NULL THEN 'changed' ELSE 'active' END,'currentAmountMinor',cq.amount_minor,'currentDescription',cq.description) END,
        'priceMinor',coalesce(q.amount_minor,${effective.price}),'oldPriceMinor',CASE WHEN q.id IS NULL THEN ${effective.old} END,${source.promotions ? "'categoryId',p.category_id," : ""}${priceWindow}'stock',CASE WHEN q.id IS NULL THEN v.stock END,
        'available',CASE WHEN q.id IS NOT NULL THEN (a.id IS NOT NULL AND a.open=1 AND a.offer_id=q.id AND q.used_order IS NULL AND ${source.madeToOrder === false ? "0" : "1"} AND EXISTS(SELECT 1 FROM products ap WHERE ap.id=a.product_id AND ap.made_to_order=1 AND ap.visible=1 AND ap.published=1 AND ap.sale_pause IS NULL AND ap.has_catalog_offer=1))
        ELSE COALESCE(NOT v.made_to_order AND v.visible AND v.product_available AND NOT v.product_paused AND v.sale_pause IS NULL AND (v.stock IS NULL OR v.stock>0),0) END,
        'image',CASE WHEN a.id IS NOT NULL THEN json(a.image) END,'photo',CASE WHEN m.id IS NOT NULL THEN json_object('id',m.id,'edgeColor',m.edge_color,'cropPosition',json(m.crop_position)) END))
      FROM (SELECT json_extract(j.value,'$.variantId') AS variant_id,json_extract(j.value,'$.quantity') AS quantity
            FROM json_each(COALESCE(c.lines,'[]')) j
            UNION ALL ${batch ? "SELECT value,0 FROM json_each(?)" : "SELECT ?,0 WHERE ? != ''"}) w
      LEFT JOIN application_offers q ON q.id=CASE WHEN substr(w.variant_id,1,6)='offer:' THEN substr(w.variant_id,7) END
      LEFT JOIN applications a ON a.id=q.application_id AND a.customer=?
      LEFT JOIN application_offers cq ON cq.id=a.offer_id
      LEFT JOIN variants v ON v.id=w.variant_id LEFT JOIN products p ON p.id=v.product_id
      LEFT JOIN media m ON m.id=COALESCE(v.photo_id, (
        SELECT pp.media_id FROM product_photos pp WHERE pp.product_id=p.id ORDER BY pp.position LIMIT 1
      )) AND m.ready=1 AND m.status='attached') AS lines
      FROM catalog_state s ${favorite ? "LEFT JOIN settings fp ON fp.key='favorite_product_program'" : ""} LEFT JOIN carts c ON c.customer=?
      LEFT JOIN idempotency i ON i.scope=? AND i.key=? WHERE s.id=1`,
      ...(source.cashback && customer.startsWith("telegram:") ? [customer] : []),
      ...(batch ? [JSON.stringify(variantIds)] : [variantId, variantId]),
      customer,
      customer,
      `cart:${customer}`,
      identity?.key ?? "",
    )
    .one();
  const saved = row.quote ? (JSON.parse(row.quote) as SavedQuote) : null;
  const prior = new Map(saved?.lines.map((line) => [line.variantId, line]));
  const parsedRows = (JSON.parse(row.lines) as Parameters<typeof toLine>[0][]).map((line) => ({
    ...toLine(line, source, prior.get(line.variantId)),
    ...(line.offer ? { offer: line.offer, image: line.image ?? null } : { offer: undefined }),
  }));
  const offerRows = currentProductPhotos(
    { storage, shop: { id: source.id }, media: { MEDIA_PUBLIC_URL: source.mediaOrigin } },
    parsedRows.filter((line) => !!line.offer),
  );
  const offerPhotos = new Map(offerRows.map((line) => [line.variantId, line]));
  const rows = parsedRows.map((line) => offerPhotos.get(line.variantId) ?? line);
  const current = reconcileQuote(
    row.revision,
    row.currency,
    rows.filter((line) => line.quantity > 0),
    saved,
  );
  const projection = projectFavoriteProduct(storage, customer, {
    enabled: favorite,
    resetRevision: source.favoriteProductReset,
    now,
    program: row.favorite_program,
  });
  const favoriteProduct = favoriteCartState(projection);
  if (favoriteProduct) current.cart.favoriteProduct = favoriteProduct;
  return {
    savedFavorite: saved?.favorite,
    legacyPrices: !!saved?.lines.length && !saved.favorite && !!favoriteProduct?.activeProductId,
    minimumMinor: source.minimumMinor ?? row.minimum_minor ?? 0,
    cashbackState: {
      favoriteDelivery:
        !!favoriteProduct ||
        !!saved?.favorite?.state ||
        (saved?.favorite?.goodsMinor !== undefined && saved.favorite.payable > saved.favorite.goodsMinor),
      fulfillment: row.cashback_fulfillment,
      receiving: row.cashback_receiving,
      program: row.cashback_program ? (JSON.parse(row.cashback_program) as CashbackProgram) : null,
      saved: row.cashback_selection
        ? (JSON.parse(row.cashback_selection) as { selection: CashbackSelection; accepted: string })
        : null,
      account: row.cashback_account ? (JSON.parse(row.cashback_account) as CashbackAccount) : null,
    },
    ...current,
    codes: {
      code: row.promo_code,
      alternative: row.promo_alternative,
      selectedPersonalId: row.selected_personal_offer,
    },
    hasAutomatic: row.has_automatic === 1,
    initial: !saved && current.cart.lines.length > 0,
    offered: rows.filter((line) => line.quantity === 0),
    previous: row.response,
    fingerprint: row.fingerprint,
  };
}
