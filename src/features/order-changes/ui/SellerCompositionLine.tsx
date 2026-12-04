import type { OrderLine } from "../../../shared/contracts/order-changes";
import type { SellerOrder } from "../../../shared/contracts/seller-order";
import { favoriteLine } from "../../../shared/favorite-line";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { ProductImage } from "../../../ui/ProductImage";
import { ProductRow } from "../../../ui/ProductRow";
import { imageSource } from "../../../ui/product-image";

export function SellerCompositionLine({
  item,
  order,
  onOpen,
}: {
  item: OrderLine;
  order: SellerOrder;
  onOpen?: () => void;
}) {
  const changed =
    order.composition?.by === "buyer"
      ? order.composition.lines.find((line) => line.after?.variantId === item.variantId)
      : undefined;
  const note = changed
    ? changed.before
      ? `Было ${changed.before.quantity} → стало ${item.quantity}`
      : "Новое"
    : undefined;
  if (!order.permissions.payments && order.composition?.by === "buyer")
    return (
      <div className="flex gap-3">
        <ProductImage {...imageSource(item.image ?? undefined)} alt="" className="w-20" />
        <div className="space-y-1">
          <p className="text-label">{item.name}</p>
          <p className="text-meta text-muted-foreground">
            {item.unit} · {item.quantity} шт.
          </p>
          {note && <p className="text-small text-status-warning-foreground">{note}</p>}
        </div>
      </div>
    );
  return (
    <ProductRow
      note={note}
      name={item.name}
      unit={item.unit}
      image={item.image ?? undefined}
      quantity={item.quantity}
      {...favoriteLine(item, order.adjustments, order.currency)}
      amountMinor={beforeRegularDiscount(item.totalMinor, item.variantId, order.adjustments)}
      currency={order.currency}
      onOpen={onOpen}
    />
  );
}
