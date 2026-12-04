import { useNavigate } from "@tanstack/react-router";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";

export function BuyerEditEntry({ order }: { order: BuyerOrder }) {
  const navigate = useNavigate();
  if (order.minimumMinor === undefined) return null;
  if (order.stage !== "placed" && order.stage !== "accepted") return null;
  return (
    <div className="c153-buyer-entry space-y-2">
      <Button
        full
        size="lg"
        variant="soft"
        disabled={!order.compositionAccess?.allowed}
        onClick={() =>
          void navigate({
            to: "/orders/$number/edit",
            params: { number: String(order.number) },
            search: buyerOrderSearch,
          })
        }
      >
        Изменить заказ
      </Button>
      {order.compositionAccess?.reason && (
        <p className="text-meta text-muted-foreground">{order.compositionAccess.reason}</p>
      )}
    </div>
  );
}
