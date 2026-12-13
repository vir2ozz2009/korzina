import { useRef } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { useOrderChange } from "../api";

export function CancelOrderSheet({
  order,
  close,
  refresh,
}: {
  order: BuyerOrder;
  close: () => void;
  refresh: () => void;
}) {
  const change = useOrderChange(order.number);
  const paid = order.compositionAccess?.paidMinor ?? 0;
  const toast = useToast();
  const attempt = useRef<{ key: string; expectedVersion: number }>(undefined);
  function cancel() {
    attempt.current ??= { key: crypto.randomUUID(), expectedVersion: order.version };
    change.mutate(attempt.current, {
      onSuccess: () => {
        close();
        toast("Заказ отменён");
      },
      onError: (error) => {
        if (error instanceof HttpError && (error.code === "CANCEL_NOT_ALLOWED" || error.code === "VERSION_CONFLICT")) {
          attempt.current = undefined;
          refresh();
        }
      },
    });
  }
  return (
    <Sheet
      open
      title="Отменить заказ?"
      onOpenChange={(open) => {
        if (!open && !change.isPending) close();
      }}
    >
      <div className="r5-region">
        <div className="stack">
          <p>Вы уверены, что хотите отменить заказ?</p>
          {order.cashback && (
            <p>
              {order.cashback.spendMinor > 0
                ? `Кэшбэк ${formatMinor(order.cashback.reservedMinor ?? order.cashback.spendMinor, order.currency)} вернётся в доступный остаток`
                : "Кэшбэк за этот заказ не будет начислен"}
            </p>
          )}
          {(order.payment === "transfer" ||
            order.paymentStatus === "confirmed" ||
            order.paymentStatus === "pending_review" ||
            paid > 0) && (
            <p className="muted">
              {paid > 0
                ? `Оплачено ${formatMinor(paid, order.currency)}. Возврат — после подтверждения отмены.`
                : "Подтверждённой оплаты нет."}
            </p>
          )}
          {change.error && <p role="alert">{change.error.message}</p>}
          <div className="sheet-actions mt-4">
            <Button full variant="secondary" disabled={change.isPending} onClick={close}>
              Не отменять
            </Button>
            <Button full loading={change.isPending} disabled={!order.canCancel} onClick={cancel}>
              Отменить заказ
            </Button>
            {change.isPending && <p role="status">Отменяем…</p>}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
