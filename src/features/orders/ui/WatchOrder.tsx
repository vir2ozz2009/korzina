import { useState } from "react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import { Button } from "../../../ui/Button";
import { ContactSheet, startContactLogin } from "../../contact";
export function WatchOrder({ order, refresh }: { order: BuyerOrder; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  if (order.telegramLinked) return null;
  return (
    <>
      <Button
        full
        variant="secondary"
        onClick={() => {
          startContactLogin("link", order.number);
          setOpen(true);
        }}
      >
        Следить за заказом в Telegram
      </Button>
      {open && (
        <ContactSheet
          mode="link"
          watchOrder={order.number}
          close={() => {
            setOpen(false);
            refresh();
          }}
        />
      )}
    </>
  );
}
