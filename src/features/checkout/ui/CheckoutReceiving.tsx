import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, MapPin, Store, Truck } from "lucide-react";
import type { Cart } from "../../../shared/contracts/cart";
import type { Receiving } from "../../../shared/contracts/receiving";
import { shopKey } from "../../../shared/shop-api";
import { Card } from "../../../ui/Card";
import { AddressSheet, activeReceiving, type ReceivingState, useSaveReceiving } from "../../receiving";

export function CheckoutReceiving({
  data,
  disabled,
  currency,
  open,
  setOpen,
}: {
  data: ReceivingState;
  disabled: boolean;
  currency: string;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const client = useQueryClient();
  const save = useSaveReceiving();
  const method = activeReceiving(data);
  const address = data.receiving?.mode === "delivery" ? data.receiving : undefined;
  if (!method)
    return (
      <Card className="c34-receiving">
        <p className="c34-warning">
          {!data.acceptingOrders
            ? (data.closedMessage ?? "Магазин временно не принимает заказы")
            : (data.unavailable?.delivery ?? data.unavailable?.pickup ?? "Сейчас нет доступных способов получения")}
        </p>
      </Card>
    );
  async function update(receiving: Receiving) {
    const current = client.getQueryData<ReceivingState>(["shop", shopKey, "receiving"]);
    const cart = client.getQueryData<Cart>(["shop", shopKey, "cart"]);
    await save.mutateAsync({
      receiving,
      expectedRevision: Math.max(current?.revision ?? data.revision, cart?.revision ?? 0),
      complete: true,
    });
    setOpen(false);
  }
  return (
    <>
      <Card className="c34-receiving">
        <div className="c34-icon-line">
          {method === "delivery" ? <Truck size={22} /> : <Store size={22} />}
          <div>
            <h2 className="text-title-3">{method === "delivery" ? "Доставка" : "Самовывоз"}</h2>
          </div>
        </div>
        {method === "delivery" ? (
          <button type="button" className="c34-action" disabled={disabled} onClick={() => setOpen(true)}>
            <MapPin size={22} />
            <span>
              <strong>Куда привезти</strong>
              <small>
                {address
                  ? [address.address, address.apartment && `кв. ${address.apartment}`].filter(Boolean).join(", ")
                  : "Укажите адрес"}
              </small>
            </span>
            <ChevronRight size={20} />
          </button>
        ) : (
          <p>{data.pickup?.address}</p>
        )}
        {method && data.unavailable?.[method] && <p className="c34-warning">{data.unavailable[method]}</p>}
      </Card>
      {save.error && <p role="alert">{save.error.message}</p>}
      {open && (
        <AddressSheet
          data={data}
          current={address}
          currency={currency}
          pending={save.isPending}
          close={() => setOpen(false)}
          save={update}
        />
      )}
    </>
  );
}
