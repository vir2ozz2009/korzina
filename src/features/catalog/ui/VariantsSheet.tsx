import { Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { quantityState } from "../../../shared/catalog/quantity";
import { formatMinor } from "../../../shared/money";
import { useFeature } from "../../../shared/useFeature";
import { AddToCart } from "../../../ui/AddToCart";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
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

export function VariantsSheet({ id }: { id: string }) {
  const restock = useFeature("restockAsk");
  const product = useProduct(id),
    cart = useCart(),
    busy = cart.pendingProducts.has(id);
  const lines = cart.query.data?.lines ?? [];
  return (
    <QueryBoundary query={product} template="list">
      {(data) => (
        <div>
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
              const request = data.madeToOrder || (restock && !variant.available && !!variant.canRestock);
              return (
                <div
                  className={`b2-variant-row ${request ? "grid-cols-[minmax(0,1fr)_max-content]!" : ""}`}
                  key={variant.id}
                >
                  <div className="b2-variant-label">
                    <VariantName name={variant.name} />
                    <small>
                      {data.madeToOrder
                        ? variant.guideMinor == null
                          ? "Цена по договорённости"
                          : `от ${formatMinor(variant.guideMinor, data.currency)}`
                        : state.reason === "Нет в наличии"
                          ? ""
                          : state.reason}
                    </small>
                  </div>
                  <div className="b2-variant-price">
                    {!data.madeToOrder && (
                      <Price
                        currency={data.currency}
                        amountMinor={variant.priceMinor}
                        oldMinor={variant.oldPriceMinor ?? undefined}
                        {...favoriteOffer(cart.favoritePrices, id, variant.id).price}
                        size="label"
                      />
                    )}
                  </div>
                  <div
                    className={`b2-variant-action ${request ? "col-span-full! justify-stretch! pb-1! [&>div]:w-full! [&_button]:w-full!" : ""}`}
                  >
                    {data.madeToOrder ? (
                      <MadeOrderButton
                        id={id}
                        name={data.name}
                        image={data.images[0] ?? null}
                        disabled={!!variant.paused}
                        compact
                      />
                    ) : !variant.available && !value ? (
                      restock && variant.canRestock ? (
                        <RestockButton variantId={variant.id} showNotice={false} compact />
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
                        <Plus size={20} />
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
          {restock && (
            <div className="made-order">
              <RestockNotice />
            </div>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
