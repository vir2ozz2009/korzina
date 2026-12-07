import { useState } from "react";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { useSellerOrderCommand } from "../../orders-api";
import { OrderPaymentSheet } from "./OrderPaymentSheet";
export function PaymentOrder({ store, order }: { store: string; order: SellerOrder }) {
  const command = useSellerOrderCommand(store);
  const [open, setOpen] = useState(true);
  return (
    <>
      <Card>
        <h2 className="text-title-3">Оплата заказа №{order.number}</h2>
        <p>{formatMinor(order.totalMinor, order.currency)}</p>
        <Button full onClick={() => setOpen(true)}>
          Проверить чек
        </Button>
      </Card>
      {open && (
        <OrderPaymentSheet
          store={store}
          order={order}
          action="confirmTransfer"
          pending={command.isPending}
          error={command.error?.message}
          close={() => setOpen(false)}
          submit={(input) =>
            command.mutate(
              { number: order.number, command: input, key: crypto.randomUUID() },
              { onSuccess: () => setOpen(false) },
            )
          }
        />
      )}
    </>
  );
}
