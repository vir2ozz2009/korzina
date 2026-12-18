import { createElement } from "react";
import { bootstrap } from "../../../app/bootstrap";
import type { StorefrontProduct } from "../../../shared/catalog/model";
import { packCount, selectOffer } from "../../../shared/catalog/offer";
import { quantityState } from "../../../shared/catalog/quantity";
import { formatMinor } from "../../../shared/money";
import { ratingNumber } from "../../../shared/rating";
import type { useCart } from "../../cart";
import { favoriteOffer } from "../../favorite-product";
import { FavoriteButton } from "../../favorites";
import { MadeOrderButton, RestockButton } from "../../made-to-order";
import { currentInventory } from "../inventory";
import type { HomeViewProps } from "./HomeView";

export function toTiles({
  products,
  currency,
  cart,
  choose,
  preferred,
  publicPrice = false,
}: {
  products: StorefrontProduct[];
  currency: string;
  cart: ReturnType<typeof useCart>;
  choose: (id: string) => void;
  preferred?: Record<string, string>;
  publicPrice?: boolean;
}): HomeViewProps["products"] {
  const lines = cart.query.data?.lines ?? [];
  return products.map((product) => {
    const offer = selectOffer(product.variants, lines, product.id);
    const manual = product.variants.find((v) => v.id === preferred?.[product.id] && (publicPrice || v.available));
    const variant = manual ?? offer.variant;
    const multiple = product.variants.length > 1;
    const value = multiple
      ? lines.filter((line) => line.productId === product.id).reduce((n, line) => n + line.quantity, 0)
      : offer.quantity;
    const groups = product.variants.flatMap((item) => (item.available ? (item.groupPromos ?? []) : []));
    const bundle = groups.find((group) => group.type === "bundle");
    const gift = groups.find((group) => group.type === "gift");
    // Native link previews/open-in-new-tab bypass ShopNavigation's click handler.
    const search = new URLSearchParams(manual ? { variant: manual.id } : undefined);
    if (bootstrap) search.set("shop", bootstrap.slug);
    const inventory = currentInventory(
      product.variants.find((v) => v.id === variant.id) ?? variant,
      lines.find((line) => line.variantId === variant.id),
    );
    const favorite = favoriteOffer(cart.favoritePrices, product.id, variant.id);
    const made = product.variants.some((item) => item.madeToOrder);
    const guides = product.variants.flatMap((item) => (item.guideMinor == null ? [] : [item.guideMinor]));
    return {
      purchaseAction:
        made && !multiple
          ? createElement(MadeOrderButton, {
              id: product.id,
              name: product.name,
              image: product.image,
              compact: true,
              disabled: !product.variants.some((item) => item.available),
            })
          : !multiple && variant.canRestock
            ? createElement(RestockButton, { variantId: variant.id, compact: true })
            : undefined,
      priceLabel: made
        ? guides.length
          ? `от ${formatMinor(Math.min(...guides), currency)}`
          : "Цена по договорённости"
        : undefined,
      badges: !made && bundle ? ["В наборе"] : [],
      promotion: !made && gift ? `${gift.buy + gift.gift} по цене ${gift.buy}` : undefined,
      id: product.id,
      action: createElement(FavoriteButton, { id: product.id }),
      rating:
        product.rating?.enabled && product.rating.count >= 3 && product.rating.average !== null
          ? ratingNumber(product.rating.average)
          : undefined,
      name: product.name,
      image: product.image,
      href: `/p/${encodeURIComponent(product.id)}${search.size ? `?${search}` : ""}`,
      unit: made ? "На заказ" : variant.name,
      quantityKey: variant.id,
      unknown: !cart.query.data,
      available: multiple ? product.variants.some((v) => v.available) : inventory.available,
      error: cart.mutation.isError && cart.mutation.variables?.line.productId === product.id,
      variants: multiple ? { label: packCount(product.variants.length), open: () => choose(product.id) } : undefined,
      from: !manual && multiple,
      stock: made || multiple || inventory.stock === null ? undefined : Math.max(0, inventory.stock - value),
      quantityReason: !made && !multiple ? quantityState(inventory, value, lines.length).reason : undefined,
      amountMinor: variant.priceMinor,
      oldMinor: variant.oldPriceMinor ?? undefined,
      ...(!made && !publicPrice && favorite.price),
      favoriteLabel: !made && favorite.selected ? "Любимый" : undefined,
      currency,
      cart: {
        value,
        max: multiple
          ? Math.max(1, value, ...product.variants.map((v) => (v.available ? (v.stock ?? 999) : 0)))
          : quantityState(inventory, value, lines.length).max,
        loading: cart.pendingProducts.has(product.id),
        disabled: !cart.query.data,
        onChooseVariant: multiple ? () => choose(product.id) : undefined,
        onChange: (quantity) =>
          cart.change(
            {
              variantId: variant.id,
              image: product.image,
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
