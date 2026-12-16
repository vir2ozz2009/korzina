import { ChevronRight } from "lucide-react";
import { quantityState } from "../../../shared/catalog/quantity";
import type { CartLine } from "../../../shared/contracts/cart";
import { favoriteLine } from "../../../shared/favorite-line";
import { multiplyMinor } from "../../../shared/money";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { ProductRow } from "../../../ui/ProductRow";
import { OfferCartLine } from "../../made-to-order";
import { CartGiftHints } from "./CartGroupPromos";
import type { CartViewProps } from "./cart-view-types";
import type { useCartDetails } from "./useCartDetails";

type Context = Pick<
  CartViewProps,
  "cart" | "checking" | "pendingProducts" | "change" | "openLine" | "query" | "addPromoItems"
>;
export function CartProductLine({
  line,
  currency,
  context,
  details,
}: {
  line: CartLine;
  currency: string;
  context: Context;
  details: ReturnType<typeof useCartDetails>;
}) {
  const { cart, checking, pendingProducts, change, openLine, query, addPromoItems } = context;
  const promoBlocked = checking || query.isError || !!pendingProducts?.size;

  const pending = pendingProducts?.has(line.productId) ?? false;
  if (line.offer)
    return (
      <li key={line.variantId}>
        <OfferCartLine
          line={line}
          currency={currency}
          disabled={checking || pending}
          remove={() => change(line, 0, currency, true)}
        />
      </li>
    );
  const previous = line.oldPriceMinor;
  const amount = multiplyMinor(line.priceMinor, line.quantity);
  const savings =
    cart?.adjustments
      .filter((item) => item.source !== "regular")
      .flatMap((item) => item.allocations ?? [])
      .filter((part) => part.variantId === line.variantId)
      .reduce((sum, part) => sum + part.amount, 0) ?? 0;
  const gift = line.available
    ? cart?.adjustments.flatMap((item) =>
        (item.allocations ?? [])
          .filter((part) => part.variantId === line.variantId && part.gifts)
          .map((part) => ({ item, count: part.gifts ?? 0 })),
      )
    : undefined;
  const giftCount = gift?.reduce((sum, part) => sum + part.count, 0) ?? 0;
  return (
    <li key={line.variantId} tabIndex={-1} data-favorite-return-row className="c34-product-row flex-wrap gap-y-0">
      <ProductRow
        variant="cart"
        minQuantity={0}
        name={line.name}
        unit={line.unit}
        image={line.image}
        quantity={line.quantity}
        max={Math.min(999, line.stock ?? 999)}
        currency={currency}
        amountMinor={
          line.available ? beforeRegularDiscount(line.totalMinor ?? amount, line.variantId, cart?.adjustments) : amount
        }
        oldMinor={previous != null ? multiplyMinor(previous, line.quantity) : savings ? amount : undefined}
        priceReason={
          cart?.favoriteProduct?.activeProductId === line.productId
            ? (cart.adjustments.find(
                (a) =>
                  a.kind === "promotion" &&
                  a.allocations?.some((part) => part.variantId === line.variantId && part.amount > 0),
              )?.label ?? (line.oldPriceMinor && line.oldPriceMinor > line.priceMinor ? "Цена по акции" : undefined))
            : undefined
        }
        {...favoriteLine(line, cart?.adjustments, currency)}
        note={quantityState(line, line.quantity).reason || undefined}
        unavailable={!line.available}
        disabled={checking || pending || query.isError}
        removeDisabled={checking || pending}
        onChange={(quantity) => change(line, quantity, currency, quantity === 0)}
        onRemove={() => change(line, 0, currency, true)}
        onOpen={openLine ? () => openLine(line) : undefined}
      />
      {giftCount > 0 && gift?.[0] && (
        <button
          type="button"
          className="mt-2 basis-full inline-flex min-h-11 items-center gap-1 rounded-pill bg-status-success px-3 text-small font-semibold text-status-success-foreground"
          onClick={(event) => details.open(gift[0].item.sourceId, event.currentTarget, line.variantId)}
        >
          {giftCount} в подарок <ChevronRight size={14} aria-hidden />
        </button>
      )}
      <CartGiftHints
        hints={line.available && !pending ? cart?.promo?.groupHints : undefined}
        variantId={line.variantId}
        blocked={promoBlocked}
        add={addPromoItems}
      />
    </li>
  );
}
