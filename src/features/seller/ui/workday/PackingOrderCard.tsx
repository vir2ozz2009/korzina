import { ChevronRight } from "lucide-react";
import type { SellerPackingRow } from "../../../../shared/contracts/workday";
import { ProductImage } from "../../../../ui/ProductImage";

export function PackingOrderCard({
  order,
  original,
  open,
}: {
  order: { number: number; name: string | null; rows: SellerPackingRow[] };
  original?: string;
  open: () => void;
}) {
  return (
    <button type="button" className="r6-card r6-assembly-card" onClick={open}>
      <div className="r6-between">
        <h3>
          №{order.number} · {order.name ?? "Имя не указано"}
        </h3>
        <ChevronRight size={18} className="r6-muted" />
      </div>
      <div className="r6-sub">осталось собрать {order.rows.length}</div>
      {original && <div className="r6-sub">Нужно было {original}</div>}
      <div className="r6-capsules">
        {order.rows.map((item) => (
          <span className="r6-capsule" key={JSON.stringify([item.productId, item.variantId])}>
            <ProductImage fit="contain" image={item.image} alt="" className="r6-product-photo" sizes="26px" />
            <span>
              {item.name} {item.variant} ×{item.quantity}
            </span>
          </span>
        ))}
      </div>
    </button>
  );
}
