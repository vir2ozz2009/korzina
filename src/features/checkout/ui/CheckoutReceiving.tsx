import { useQueryClient } from "@tanstack/react-query";
import { MapPin, Store, Truck } from "lucide-react";
import { useState } from "react";
import type { Receiving } from "../../../shared/contracts/receiving";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TextArea } from "../../../ui/TextArea";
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
  const [comment, setComment] = useState(data.receiving?.mode === "pickup" ? (data.receiving.comment ?? "") : "");
  async function update(receiving: Receiving) {
    const current = client.getQueryData<ReceivingState>(["shop", shopKey, "receiving"]);
    await save.mutateAsync({ receiving, expectedRevision: current?.revision ?? data.revision, complete: true });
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
                  ? [
                      address.address,
                      address.apartment && `кв. ${address.apartment}`,
                      address.entrance && `подъезд ${address.entrance}`,
                      address.floor && `этаж ${address.floor}`,
                      address.intercom && `домофон ${address.intercom}`,
                      address.comment,
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : "Укажите адрес"}
              </small>
            </span>
          </button>
        ) : (
          <p>{data.pickup?.address}</p>
        )}
        {method && data.unavailable?.[method] && <p className="c34-warning">{data.unavailable[method]}</p>}
      </Card>
      {method === "pickup" && (
        <Card>
          <TextArea
            label="Комментарий магазину"
            maxLength={500}
            value={comment}
            disabled={disabled || save.isPending}
            onChange={(event) => setComment(event.target.value)}
            onBlur={() => {
              if (comment !== (data.receiving?.comment ?? "")) void update({ mode: "pickup", comment });
            }}
          />
        </Card>
      )}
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
      {!method && <Button onClick={() => history.back()}>К корзине</Button>}
    </>
  );
}
