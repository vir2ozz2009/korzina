import { Store, Truck } from "lucide-react";
import { useToast } from "../../../app/shell/ToastProvider";
import { Card } from "../../../ui/Card";
import { ListItem } from "../../../ui/ListItem";
import { type ReceivingState, useReceiving, useSaveReceiving } from "../api";

export function activeReceiving(
  data: Pick<ReceivingState, "receiving" | "delivery" | "pickup" | "unavailable"> & {
    effectiveMode?: "delivery" | "pickup" | null;
  },
) {
  if ("effectiveMode" in data) return data.effectiveMode ?? undefined;
  if (data.receiving && data[data.receiving.mode] && !data.unavailable?.[data.receiving.mode])
    return data.receiving.mode;
  if (data.delivery && !data.unavailable?.delivery) return "delivery";
  if (data.pickup && !data.unavailable?.pickup) return "pickup";
}

export function CartShipping({
  disabled,
  revision,
  deliveryCondition,
}: {
  disabled: boolean;
  currency: string;
  revision: number;
  open: boolean;
  setOpen: (value: boolean) => void;
  deliveryCondition?: string;
}) {
  const query = useReceiving();
  const save = useSaveReceiving();
  const toast = useToast();
  if (!query.data)
    return query.isError ? (
      <ListItem title="Не удалось проверить доставку" value="Повторить" onClick={() => void query.refetch()} />
    ) : null;
  const data = query.data;
  return (
    <CartShippingView
      data={data}
      deliveryCondition={deliveryCondition}
      blocked={disabled || save.isPending}
      choose={(mode) => {
        save.mutate(
          { mode, expectedRevision: Math.max(revision, data.revision) },
          { onError: (error) => toast(error.message) },
        );
      }}
    />
  );
}

export function CartShippingView({
  data,
  blocked,
  choose,
  deliveryCondition,
}: {
  data: Pick<
    ReceivingState,
    "delivery" | "pickup" | "receiving" | "unavailable" | "acceptingOrders" | "closedMessage" | "availability"
  >;
  blocked?: boolean;
  choose?: (mode: "pickup" | "delivery") => void;
  editAddress?: () => void;
  deliveryCondition?: string;
}) {
  const method = activeReceiving(data);
  return (
    <Card className="c34-cart-receiving">
      <div className="c34-choices c34-receiving-choices">
        {(["delivery", "pickup"] as const)
          .filter((mode) => data[mode])
          .map((mode) => (
            <button
              type="button"
              key={mode}
              className={method === mode ? "selected" : ""}
              aria-pressed={method === mode}
              disabled={blocked || !!data.unavailable?.[mode]}
              onClick={() => choose?.(mode)}
            >
              <span className="c34-receiving-main">
                {mode === "delivery" ? <Truck size={22} aria-hidden /> : <Store size={22} aria-hidden />}
                <strong>{mode === "delivery" ? "Доставка" : "Самовывоз"}</strong>
              </span>
              {mode === "delivery" && (deliveryCondition || data.unavailable?.delivery) && (
                <small className="c34-delivery-condition text-micro">
                  {data.unavailable?.delivery ?? deliveryCondition}
                </small>
              )}
            </button>
          ))}
      </div>
      {!data.acceptingOrders && <p role="status">{data.closedMessage ?? "Магазин временно не принимает заказы"}</p>}
      {data.acceptingOrders && !data.delivery && !data.pickup && (
        <p className="c34-warning">Сейчас нет доступных способов получения</p>
      )}
    </Card>
  );
}
