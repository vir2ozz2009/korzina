import { createElement } from "react";
import { bootstrap } from "../../../app/bootstrap";
import type { StorefrontProduct } from "../../../shared/catalog/model";
import { selectOffer } from "../../../shared/catalog/offer";
import { ratingNumber } from "../../../shared/contracts/reviews";
import type { useCart } from "../../cart";
import { favoriteOffer } from "../../favorite-product";
import { FavoriteButton } from "../../favorites";
import type { HomeViewProps } from "./HomeView";

export function toTiles({
  products,
  currency,
  cart,
  choose,
  preferred,
}: {
  products: StorefrontProduct[];
  currency: string;
  cart: ReturnType<typeof useCart>;
  choose: (id: string) => void;
  preferred?: Record<string, string>;
}): HomeViewProps["products"] {
  const lines = cart.query.data?.lines ?? [];
  return products.map((product) => {
    const offer = selectOffer(product.variants, lines, product.id);
    const manual = product.variants.find((v) => v.id === preferred?.[product.id] && v.available);
    const variant = manual ?? offer.variant;
    const value = manual ? (lines.find((line) => line.variantId === manual.id)?.quantity ?? 0) : offer.quantity;
    const multiple = !manual && offer.multiple;
    const available = selectOffer(product.variants, [], product.id);
    const group =
      variant.groupPromos?.[0] ?? product.variants.find((item) => item.groupPromos?.length)?.groupPromos?.[0];
    // Native link previews/open-in-new-tab bypass ShopNavigation's click handler.
    const search = new URLSearchParams(manual ? { variant: manual.id } : undefined);
    if (bootstrap) search.set("shop", bootstrap.slug);
    const favorite = favoriteOffer(cart.favoritePrices, product.id, variant.id);
    return {
      ...(group && {
        promotion:
          group.type === "gift" ? `${group.buy + group.gift} по цене ${group.buy}` : `В наборе «${group.name}»`,
      }),
      id: product.id,
      action: createElement(FavoriteButton, { id: product.id }),
      rating:
        product.rating?.enabled && product.rating.count >= 3 && product.rating.average !== null
          ? ratingNumber(product.rating.average)
          : undefined,
      name: product.name,
      image: product.image ?? undefined,
      href: `/p/${encodeURIComponent(product.id)}${search.size ? `?${search}` : ""}`,
      unit: multiple ? "" : (manual?.name ?? offer.unit),
      variants: available.multiple ? { label: available.unit, open: () => choose(product.id) } : undefined,
      from: !manual && offer.from,
      stock: multiple ? undefined : variant.stock,
      amountMinor: variant.priceMinor,
      oldMinor: variant.oldPriceMinor ?? undefined,
      ...favorite.price,
      favoriteLabel: favorite.selected,
      priceReason: favorite.reason,
      currency,
      cart: {
        value,
        max: variant.available ? (variant.stock ?? 999) : 0,
        loading: cart.pendingProducts.has(product.id),
        disabled: !cart.query.data,
        onChooseVariant: multiple ? () => choose(product.id) : undefined,
        onChange: (quantity) =>
          cart.change(
            {
              variantId: variant.id,
              productId: product.id,
              name: product.name,
              unit: variant.name,
              quantity: value,
              priceMinor: variant.priceMinor,
              stock: variant.stock,
              available: variant.available,
            },
            quantity,
            currency,
          ),
      },
    };
  });
}
