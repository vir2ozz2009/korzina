import { cartTotals } from "../../../src/shared/cart-totals";
import type { Cart, CartIssue, CartLine, CartReview } from "../../../src/shared/contracts/cart";
import type { CropPosition } from "../../../src/shared/contracts/media";
import type { TopupPricing } from "../../../src/shared/promo/hint-source";
import { catalogImage } from "../catalog/images";
import type { DeliveryContext } from "../promo/delivery-calculation";

export type SavedLine = Pick<
  CartLine,
  "variantId" | "productId" | "name" | "unit" | "priceMinor" | "quantity" | "available" | "offer"
>;
export type SavedQuote = {
  lines: SavedLine[];
  review?: CartReview;
  favorite?: { state: Cart["favoriteProduct"]; payable: number; goodsMinor?: number };
};
type LiveLine = Omit<CartLine, "image" | "productId" | "available" | "offer"> & {
  productId: string | null;
  available: 0 | 1;
  image?: CartLine["image"];
  offer?: CartLine["offer"];
  photo: { id: string; edgeColor: string | null; cropPosition: CropPosition | null } | null;
};
export type CartSource = {
  madeToOrder?: boolean;
  codesCursor?: string;
  id: string;
  mediaOrigin: string;
  promotions?: boolean;
  cashback?: boolean;
  favoriteProduct?: boolean;
  favoriteProductReset?: number;
  minimumMinor?: number;
  now?: number;
  maps?: boolean;
  timeZone?: string;
  deliveryContext?: DeliveryContext;
  captureTopupPricing?: (pricing: TopupPricing) => void;
};

export function toLine(live: LiveLine, source: CartSource, saved?: SavedLine): CartLine {
  if (!live.productId)
    return {
      variantId: live.variantId,
      quantity: live.quantity,
      productId: saved?.productId ?? "",
      name: saved?.name ?? "Товар больше недоступен",
      unit: saved?.unit ?? "",
      priceMinor: saved?.priceMinor ?? 0,
      stock: 0,
      available: false,
      image: null,
      ...(saved?.offer && { offer: saved.offer }),
    };
  const { photo, ...line } = live;
  return {
    ...line,
    productId: live.productId,
    available: !!live.available,
    image: photo
      ? catalogImage(photo.id, source.id, source.mediaOrigin, {
          edgeColor: photo.edgeColor ?? undefined,
          cropPosition: photo.cropPosition ?? undefined,
        })
      : null,
  };
}

export function reconcileQuote(revision: number, currency: string, lines: CartLine[], saved: SavedQuote | null) {
  const old = new Map(saved?.lines.map((line) => [line.variantId, line]));
  const issues = new Map(saved?.review?.changes.map((issue) => [issue.variantId, issue]));
  let changed = false;
  const current = lines.map((line) => {
    const prior = old.get(line.variantId);
    const quantity = line.available ? Math.min(line.quantity, line.stock ?? 999) : line.quantity;
    const repriced = prior && prior.priceMinor !== line.priceMinor;
    if (quantity !== line.quantity || repriced || (prior && prior.available !== line.available)) {
      changed = true;
      const issue: CartIssue = { ...issues.get(line.variantId), variantId: line.variantId };
      if (repriced) issue.oldPriceMinor ??= prior.priceMinor;
      if (quantity !== line.quantity) issue.remaining = quantity;
      issue.unavailable = !line.available;
      if (line.offer) {
        issue.offerChanged = true;
        issue.applicationId = line.offer.applicationId;
      }
      issues.set(line.variantId, issue);
    }
    return { ...line, quantity };
  });
  const review = issues.size
    ? {
        ...saved?.review,
        beforeMinor:
          saved?.review?.beforeMinor ??
          cartTotals(saved?.lines.map((line) => ({ ...line, stock: null, image: null })) ?? lines).totalMinor,
        changes: [...issues.values()],
      }
    : saved?.review;
  const cart: Cart = { revision: revision + Number(changed), currency, ...cartTotals(current), review };
  return { cart, changed };
}

export const cartPayable = (cart: Cart) => cart.totalMinor + (cart.delivery?.feeMinor ?? 0);

export function savedQuote(cart: Cart): SavedQuote {
  return {
    review: cart.review,
    ...(cart.lines.length && {
      favorite: {
        state: cart.favoriteProduct,
        goodsMinor: cart.totalMinor,
        payable: cartPayable(cart),
      },
    }),
    lines: cart.lines.map(
      ({ variantId, productId, name, unit, priceMinor, catalogPriceMinor, quantity, available, offer }) => ({
        variantId,
        productId,
        name,
        unit,
        priceMinor: catalogPriceMinor ?? priceMinor,
        quantity,
        available,
        ...(offer && { offer }),
      }),
    ),
  };
}
