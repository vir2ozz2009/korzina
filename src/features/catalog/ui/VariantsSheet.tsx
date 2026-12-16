import { Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { quantityState } from "../../../shared/catalog/quantity";
import { formatMinor } from "../../../shared/money";
import { AddToCart } from "../../../ui/AddToCart";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
import { ProductImage } from "../../../ui/ProductImage";
import { useCart } from "../../cart";
import { favoriteOffer } from "../../favorite-product";
import { MadeOrderButton, RestockButton, RestockNotice } from "../../made-to-order";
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

export function VariantsSheet({ id, restockLayout = false }: { id: string; restockLayout?: boolean }) {
  const product = useProduct(id),
    cart = useCart(),
    busy = cart.pendingProducts.has(id);
  const lines = cart.query.data?.lines ?? [];
  return (
    <QueryBoundary query={product} template="list">
      {(data) => (
        <div className={restockLayout ? "made-order" : undefined}>
          <div className={restockLayout ? "stack m-variants" : "b2-variant-rows"}>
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
                <div className={restockLayout ? "variant-row" : "b2-variant-row"} key={variant.id}>
                  {restockLayout && (
                    <ProductImage
                      image={data.images.find((image) => image.id === variant.photoId) ?? data.images[0] ?? null}
                      alt={data.name}
                      className="thumb"
                    />
                  )}
                  <div className={restockLayout ? "grow" : "b2-variant-label"}>
                    {restockLayout ? (
                      <>
                        {" "}
                        <strong title={variant.name}>{variant.name}</strong>
                        <small>
                          {data.madeToOrder
                            ? variant.guideMinor == null
                              ? "Цена по договорённости"
                              : `от ${formatMinor(variant.guideMinor, data.currency)}`
                            : formatMinor(
                                favoriteOffer(cart.favoritePrices, id, variant.id).price?.amountMinor ??
                                  variant.priceMinor,
                                data.currency,
                              )}
                        </small>
                        {!data.madeToOrder && !variant.available && <small>Нет в наличии</small>}
                      </>
                    ) : (
                      <>
                        <VariantName name={variant.name} />
                        <small>{state.reason === "Нет в наличии" ? "" : state.reason}</small>
                      </>
                    )}
                  </div>
                  {!restockLayout && (
                    <div className="b2-variant-price">
                      <Price
                        currency={data.currency}
                        amountMinor={variant.priceMinor}
                        oldMinor={variant.oldPriceMinor ?? undefined}
                        {...favoriteOffer(cart.favoritePrices, id, variant.id).price}
                        size="label"
                      />
                    </div>
                  )}
                  <div className={restockLayout ? "shrink-0" : "b2-variant-action"}>
                    {data.madeToOrder ? (
                      <MadeOrderButton
                        id={id}
                        name={data.name}
                        image={data.images[0] ?? null}
                        disabled={!!variant.paused}
                        compact
                      />
                    ) : !variant.available && !value ? (
                      restockLayout && variant.canRestock ? (
                        <RestockButton variantId={variant.id} showNotice={false} />
                      ) : (
                        <span role="status" className="b2-row-unavailable">
                          Нет
                        </span>
                      )
                    ) : !value ? (
                      <IconButton
                        background="card"
                        aria-label={`Добавить ${variant.name}`}
                        disabled={busy || !cart.query.data || state.max <= 0}
                        onClick={() => change(1)}
                      >
                        {restockLayout ? <span className="plus">+</span> : <Plus size={20} />}
                      </IconButton>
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
          {restockLayout && <RestockNotice />}
        </div>
      )}
    </QueryBoundary>
  );
}
