import { useRef, useState } from "react";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";

export function CashbackRules() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <ListItem ref={trigger} title="Правила кэшбэка" onClick={() => setOpen(true)} />
      <Sheet title="Правила кэшбэка" open={open} returnFocus={trigger} onOpenChange={setOpen}>
        <p>Начисляем после получения и оплаты заказа</p>
      </Sheet>
    </>
  );
}
