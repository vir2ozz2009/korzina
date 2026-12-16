import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { CartLine } from "../../../shared/contracts/cart";
import type { catalogProductContract } from "../../../shared/contracts/catalog";
import { formatMinor } from "../../../shared/money";
import { Chip } from "../../../ui/Chip";
import type { useCart } from "../../cart";
import { favoriteOffer } from "../../favorite-product";

export function ProductVariants({
  variants,
  selected,
  lines,
  prices,
  productId,
  currency,
  madeToOrder = false,
}: {
  variants: ReturnType<typeof catalogProductContract.parse>["variants"];
  selected: string;
  lines: CartLine[];
  prices: ReturnType<typeof useCart>["favoritePrices"];
  productId: string;
  currency: string;
  madeToOrder?: boolean;
}) {
  const chips = useRef<HTMLFieldSetElement>(null),
    navigate = useNavigate();
  useEffect(() => {
    if (!selected) return;
    const rail = chips.current,
      button = rail?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!rail || !button) return;
    const frame = rail.getBoundingClientRect(),
      item = button.getBoundingClientRect();
    if (item.left < frame.left) rail.scrollLeft += item.left - frame.left;
    else if (item.right > frame.right) rail.scrollLeft += item.right - frame.right;
  }, [selected]);
  if (variants.length < 2) return null;
  return (
    <fieldset className="b2-variants" ref={chips} aria-label="Фасовки">
      {variants.map((item) => {
        const quantity = lines.find((line) => line.variantId === item.id)?.quantity ?? 0;
        const price = favoriteOffer(prices, productId, item.id).price?.amountMinor ?? item.priceMinor;
        return (
          <Chip
            key={item.id}
            selected={item.id === selected}
            className={!madeToOrder && !item.available ? "b2-missing" : ""}
            aria-label={
              madeToOrder
                ? item.name
                : `${item.name} · ${formatMinor(price, currency)}${!item.available ? " · нет" : ""}`
            }
            onClick={() =>
              void navigate({
                to: ".",
                search: (previous) => ({ ...previous, variant: item.id }),
                replace: true,
                resetScroll: false,
              })
            }
          >
            <span className="b2-pack-name" title={item.name}>
              {item.name}
            </span>
            {!madeToOrder && (
              <span className="b2-pack-price">
                {" "}
                · {formatMinor(price, currency)}
                {!item.available ? " · нет" : ""}
              </span>
            )}
            {item.id !== selected && quantity > 0 && (
              <span role="status" className="b2-variant-number" aria-label={`${quantity} в корзине`}>
                {quantity}
              </span>
            )}
          </Chip>
        );
      })}
    </fieldset>
  );
}
