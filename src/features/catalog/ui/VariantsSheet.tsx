import { Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { quantityState } from "../../../shared/catalog/quantity";
import { AddToCart } from "../../../ui/AddToCart";
import { Price } from "../../../ui/Price";
import { useCart } from "../../cart";
import { favoriteOffer } from "../../favorite-product";
import { currentInventory } from "../inventory";
import { useProduct } from "../product-api";

function VariantName({ name }: { name: string }) {
  const ref = useRef<HTMLElement>(null);
  const [display, setDisplay] = useState(name);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const suffix = name.match(/(?:\d+\s*[×x]\s*)?\d+(?:[.,]\d+)?\s*(?:кг|г|мл|л|шт\.?)$/u)?.[0];
      if (!suffix) return;
      const canvas = document.createElement("canvas"),
        context = canvas.getContext("2d");
      if (!context) return;
      const style = getComputedStyle(node);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const fits = (text: string) => {
        let rows = 1,
          width = 0;
        for (const word of text.split(/\s+/u)) {
          const size = context.measureText(`${width ? " " : ""}${word}`).width;
          if (width && width + size > node.clientWidth) {
            rows++;
            width = context.measureText(word).width;
          } else width += size;
        }
        return rows <= 2;
      };
      if (fits(name)) {
        setDisplay(name);
        return;
      }
      const words = name.slice(0, -suffix.length).trim().split(/\s+/u);
      while (words.length && !fits(`${words.join(" ")}… ${suffix}`)) words.pop();
      setDisplay(`${words.join(" ")}… ${suffix}`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [name]);
  return (
    <strong ref={ref} title={name}>
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{name}</span>
    </strong>
  );
}

export function VariantsSheet({ id }: { id: string }) {
  const product = useProduct(id),
    cart = useCart(),
    busy = cart.pendingProducts.has(id);
  const lines = cart.query.data?.lines ?? [];
  return (
    <QueryBoundary query={product} template="list">
      {(data) => (
        <div className="b2-variant-rows">
          {data.variants.map((variant) => {
            const value = lines.find((line) => line.variantId === variant.id)?.quantity ?? 0;
            const state = quantityState(
              currentInventory(
                variant,
                lines.find((line) => line.variantId === variant.id),
              ),
              value,
              lines.length,
            );
            const change = (quantity: number) =>
              cart.change(
                {
                  variantId: variant.id,
                  image: data.images.find((image) => image.id === variant.photoId) ?? data.images[0] ?? null,
                  productId: data.id,
                  name: data.name,
                  unit: variant.name,
                  quantity: value,
                  priceMinor: variant.priceMinor,
                  stock: variant.stock,
                  available: variant.available,
                },
                quantity,
                data.currency,
              );
            return (
              <div className="b2-variant-row" key={variant.id}>
                <div className="b2-variant-label">
                  <VariantName name={variant.name} />
                  <small>{state.reason === "Нет в наличии" ? "" : state.reason}</small>
                </div>
                <div className="b2-variant-price">
                  <Price
                    currency={data.currency}
                    amountMinor={variant.priceMinor}
                    oldMinor={variant.oldPriceMinor ?? undefined}
                    {...favoriteOffer(cart.favoritePrices, id, variant.id).price}
                    size="label"
                  />
                </div>
                <div className="b2-variant-action">
                  {!variant.available && !value ? (
                    <span role="status" className="b2-row-unavailable" aria-label="Нет в наличии">
                      Нет
                    </span>
                  ) : !value ? (
                    <button
                      type="button"
                      className="b2-row-add"
                      aria-label={`Добавить ${variant.name}`}
                      disabled={busy || !cart.query.data || state.max <= 0}
                      onClick={() => change(1)}
                    >
                      <Plus size={20} />
                    </button>
                  ) : (
                    <AddToCart
                      value={value}
                      max={state.max}
                      disabled={busy || !cart.query.data}
                      loading={cart.pendingProducts.get(data.id) === variant.id}
                      limitReason={null}
                      onChange={change}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </QueryBoundary>
  );
}
