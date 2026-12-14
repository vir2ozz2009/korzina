import type { OrderLine } from "../../../shared/contracts/order-changes";
import type { SellerOrder } from "../../../shared/contracts/seller-order";
import { favoriteLine } from "../../../shared/favorite-line";
import { formatMinor } from "../../../shared/money";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { ProductImage } from "../../../ui/ProductImage";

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
  return (
    <div className="flex items-center gap-3">
      <ProductImage
        fit="contain"
        image={item.image}
        alt=""
        className="r6-product-photo size-12 shrink-0"
        sizes="48px"
      />
      <button
        type="button"
        aria-label={onOpen ? `Изменить ${item.name}` : undefined}
        className="r6-product-copy"
        disabled={!onOpen}
        onClick={onOpen}
      >
        <strong>{item.name}</strong>
        <small>
          {item.quantity > 1 ? `${item.quantity} × ` : ""}
          {item.unit}
          {order.permissions.payments
            ? ` · ${formatMinor(beforeRegularDiscount(item.totalMinor, item.variantId, order.adjustments), order.currency)}`
            : ""}
        </small>
        {order.permissions.payments && favoriteLine(item, order.adjustments, order.currency)?.priceReason && (
          <small>{favoriteLine(item, order.adjustments, order.currency)?.priceReason}</small>
        )}
        {note && <small>{note}</small>}
      </button>
    </div>
  );
}
