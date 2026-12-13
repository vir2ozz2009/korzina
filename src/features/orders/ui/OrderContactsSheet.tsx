import { useNavigate } from "@tanstack/react-router";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { useShopContacts } from "../../checkout";

export function OrderContactsSheet({ close, number }: { close: () => void; number: number }) {
  const navigate = useNavigate();
  const contacts = useShopContacts(true);
  return (
    <Sheet
      open
      title="Связаться с магазином"
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <ListItem
        title="Написать в чат"
        onClick={() => {
          close();
          void navigate({ to: "/orders/$number/chat", params: { number: String(number) }, search: buyerOrderSearch });
        }}
      />
      {contacts.isPending && <p role="status">Загружаем контакты…</p>}
      {contacts.isError && <Button onClick={() => void contacts.refetch()}>Повторить</Button>}
      {contacts.data?.length === 0 && <p>Контакты магазина пока не указаны</p>}
      {contacts.data?.map(({ title, href }) => (
        <ListItem key={href} title={title} href={href} />
      ))}
    </Sheet>
  );
}
