import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { orderLineKey } from "../../../shared/contracts/order-changes";
import { favoriteLine } from "../../../shared/favorite-line";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ProductImage } from "../../../ui/ProductImage";
import { OrderReview } from "../../reviews";
import { productWord } from "../product-word";

export function OrderProducts({ order }: { order: BuyerOrder }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const changed = new Set(order.composition?.lines.filter((l) => l.status === "pending").map((l) => l.id));
  const visible = order.lines.filter((line, index) => expanded || index < 3 || changed.has(orderLineKey(line)));
  const hidden = order.lines.length - visible.length;
  const removed =
    order.composition?.lines.filter(
      (l) => l.before && !l.after && !order.lines.some((s) => orderLineKey(s) === l.id),
    ) ?? [];
  return (
    <Card id="order-items" className="r5-card order-products">
      <div className="inline-between">
        <h2>
          Состав · {order.lines.length} {productWord(order.lines.length)}
        </h2>
        {order.compositionAccess?.allowed && (
          <button
            type="button"
            className="text-button"
            onClick={() =>
              void navigate({
                to: "/orders/$number/edit",
                params: { number: String(order.number) },
                search: buyerOrderSearch,
              })
            }
          >
            Изменить
          </button>
        )}
      </div>
      {visible.map((line) => {
        const favorite = favoriteLine(line, order.adjustments, order.currency);
        return (
          <div className="product-line" key={orderLineKey(line)}>
            <span className="photo-box size-12">
              <ProductImage image={line.image} alt="" sizes="48px" className="size-full" />
            </span>
            <div className="grow product-name">
              {line.name}
              {line.unit && line.unit !== "1 шт." && !line.name.includes(line.unit) ? `, ${line.unit}` : ""}
              {line.quantity > 1 && ` × ${line.quantity}`}
              {changed.has(orderLineKey(line)) ? (
                <small>Предложена замена</small>
              ) : (
                favorite && <small className="muted">{favorite.priceReason}</small>
              )}
              {order.stage === "completed" && <OrderReview number={order.number} line={line} />}
            </div>
            <span className="product-price">
              <strong className="block">{formatMinor(line.totalMinor, order.currency)}</strong>
              {favorite?.oldMinor && (
                <del className="muted block">{formatMinor(favorite.oldMinor, order.currency)}</del>
              )}
            </span>
          </div>
        );
      })}
      {removed.map((line) => (
        <div className="product-line removed-product" key={line.id}>
          <span className="photo-box size-12">
            <ProductImage image={line.before?.image ?? null} alt="" sizes="48px" className="size-full" />
          </span>
          <div className="grow product-name">
            {line.before?.name}
            <small>Нет в наличии — убрали</small>
          </div>
          <del>{formatMinor(line.before?.totalMinor ?? 0, order.currency)}</del>
        </div>
      ))}
      {hidden > 0 && (
        <Button full variant="secondary" onClick={() => setExpanded(true)}>
          Ещё {hidden} {productWord(hidden)}
        </Button>
      )}
    </Card>
  );
}
