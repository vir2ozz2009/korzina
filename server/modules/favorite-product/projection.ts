import type {
  FavoriteAssignment,
  FavoriteAssignmentView,
  FavoriteProductTerms,
} from "../../../src/shared/contracts/favorite-product";
import { catalogImage } from "../catalog/images";
import { assortmentContains, readFavoriteProgram } from "./program";

export type ChoiceState = {
  revision: number;
  current: FavoriteAssignment | null;
  future: FavoriteAssignment | null;
  changeAllowedAt: number | null;
  currentReplacementUsed?: boolean;
  event?: { action: "choose" | "renew" | "merge"; reason: "unavailable" | null; at: number };
};

const emptyChoice: ChoiceState = { revision: 0, current: null, future: null, changeAllowedAt: null };

export function effectiveChoice(state: ChoiceState, now: number): ChoiceState {
  return state.future && state.future.startAt <= now
    ? { ...state, current: state.future, future: null, currentReplacementUsed: undefined }
    : state;
}

export function decodeChoice(row?: { revision: number; state: string }): ChoiceState {
  return row ? { ...JSON.parse(row.state), revision: row.revision } : emptyChoice;
}

export function persistChoice(storage: DurableObjectStorage, customer: string, { revision, ...state }: ChoiceState) {
  storage.sql.exec(
    `INSERT INTO favorite_product_choices(customer,revision,state) VALUES(?,?,?)
     ON CONFLICT(customer) DO UPDATE SET revision=excluded.revision,state=excluded.state`,
    customer,
    revision,
    JSON.stringify(state),
  );
}

type Product = {
  id: string;
  name: string;
  suitable: number;
  variantId?: string;
  soldOut?: number;
  photo: string | null;
};
type Options = {
  enabled: boolean;
  resetRevision?: number;
  now: number;
  /** Supply the value of the favorite_product_program setting already read by cart state; null means absent. */
  program?: string | null;
  images?: { shopId: string; origin: string };
};
export type FavoriteProductProjection = {
  program: FavoriteProductTerms;
  programRevision: number;
  choiceRevision: number;
  current: FavoriteAssignmentView | null;
  future: FavoriteAssignmentView | null;
  activeProductId: string | null;
  nextChangeAt: number | null;
  changeAllowedAt: number | null;
  currentReplacementUsed?: boolean;
};

function asAssignment(
  value: FavoriteAssignment | null,
  item: Product | null,
  terms: FavoriteProductTerms,
  images: Options["images"],
  replacedAt?: number,
) {
  const visible = value && item?.suitable && assortmentContains(terms, value.productId) ? item : null;
  return (
    value && {
      ...value,
      effectiveEndAt: replacedAt === undefined ? value.endAt : Math.min(value.endAt ?? Infinity, replacedAt),
      ...(images && visible && { variantId: visible.variantId ?? null, soldOut: !!visible.soldOut }),
      name: visible?.name ?? null,
      image: visible && images ? catalogImage(visible.photo, images.shopId, images.origin) : null,
      unavailable: !visible,
    }
  );
}

export function projectFavoriteProduct(
  storage: DurableObjectStorage,
  subject: string,
  { enabled, resetRevision, now, program, images }: Options,
): FavoriteProductProjection | null {
  if (!enabled) return null;
  const { published, status, publishedRevision } = readFavoriteProgram(storage, program, resetRevision);
  if (status !== "active" || !published || publishedRevision === null) return null;
  const item = (path: "current" | "future") => `(
    SELECT json_object('id',p.id,'name',p.name,'suitable',p.published AND p.visible AND p.has_catalog_offer,
      ${images ? "'soldOut',p.catalog_sold_out,'variantId',(SELECT v.id FROM variants v WHERE v.product_id=p.id AND v.visible=1 ORDER BY (v.sale_pause IS NULL AND NOT v.product_paused AND (v.stock IS NULL OR v.stock>0)) DESC,v.position,v.id LIMIT 1)," : ""}
      'photo',${images ? "(SELECT media_id FROM product_photos WHERE product_id=p.id ORDER BY position LIMIT 1)" : "NULL"})
    FROM products p WHERE p.id=json_extract(c.state,'$.${path}.productId')
  )`;
  const row = storage.sql
    .exec<{ revision: number; state: string; current: string | null; future: string | null }>(
      `SELECT c.revision,c.state,${item("current")} AS current,${item("future")} AS future
        FROM favorite_product_choices c WHERE c.customer=?`,
      subject,
    )
    .toArray()[0];
  const saved = decodeChoice(row);
  const choice = effectiveChoice(saved, now);
  const currentProduct = saved.future === choice.current ? row?.future : row?.current;
  const current = asAssignment(
    choice.current,
    currentProduct ? JSON.parse(currentProduct) : null,
    published,
    images,
    choice.future?.startAt,
  );
  const future = asAssignment(choice.future, row?.future ? JSON.parse(row.future) : null, published, images);
  const active =
    current && current.startAt <= now && !current.unavailable && (current.endAt === null || current.endAt > now);
  const boundary = Math.min(
    current?.endAt !== null && current?.endAt !== undefined && current.endAt > now ? current.endAt : Infinity,
    future?.startAt ?? Infinity,
  );
  return {
    program: published,
    programRevision: publishedRevision,
    choiceRevision: choice.revision,
    current,
    future,
    activeProductId: active ? current.productId : null,
    nextChangeAt: Number.isFinite(boundary) ? boundary : null,
    changeAllowedAt: choice.changeAllowedAt,
    currentReplacementUsed: choice.currentReplacementUsed,
  };
}

export function withoutDisplay(assignment: FavoriteAssignmentView | null): FavoriteAssignment | null {
  if (!assignment) return null;
  const {
    variantId: _variant,
    soldOut: _stock,
    name: _name,
    image: _image,
    unavailable: _unavailable,
    effectiveEndAt: _end,
    ...value
  } = assignment;
  return value;
}
