import { useToast } from "../../../app/shell/ToastProvider";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { CancelOrderSheet } from "./CancelOrderSheet";
import { OrderContactsSheet } from "./OrderContactsSheet";
import { OrderProofSheet } from "./OrderProofSheet";
import { RefundDetailsSheet } from "./RefundDetailsSheet";
import { RepeatSheet } from "./RepeatSheet";
import { TopUpSheet } from "./TopUpSheet";
export function OrderSheets({
  sheet,
  order,
  close,
  number,
  changed,
  refresh,
}: {
  sheet: string | undefined;
  order: BuyerOrder;
  close: () => void;
  number: number;
  changed?: string;
  refresh: () => void;
}) {
  const toast = useToast();
  return (
    <>
      {sheet === "cancel" && <CancelOrderSheet order={order} close={close} refresh={refresh} />}
      {sheet === "repeat" && <RepeatSheet number={number} currency={order.currency} close={close} />}
      {sheet === "top-up" && <TopUpSheet order={order} close={close} initialPay={!!changed} />}
      {sheet === "refund" && order.refund && !order.refund.details && (
        <RefundDetailsSheet order={order} close={close} />
      )}
      {sheet === "proof" && (
        <OrderProofSheet
          order={order}
          close={close}
          saved={() => {
            close();
            toast("Чек сохранён");
          }}
        />
      )}
      {sheet === "contacts" && <OrderContactsSheet number={number} close={close} />}
    </>
  );
}
