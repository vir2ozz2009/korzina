import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, ExternalLink, MessageCircle, Phone, Send } from "lucide-react";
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
      <div className="r5-region">
        <div className="row-group">
          <div className="r5-kit-row">
            <ListItem
              size="lg"
              variant="plain"
              icon={<MessageCircle size={22} />}
              value={<ChevronRight size={18} />}
              title="Написать в чат"
              onClick={() => {
                close();
                void navigate({
                  to: "/orders/$number/chat",
                  params: { number: String(number) },
                  search: buyerOrderSearch,
                });
              }}
            />
          </div>
          {contacts.isPending && <p role="status">Загружаем контакты…</p>}
          {contacts.isError && <Button onClick={() => void contacts.refetch()}>Повторить</Button>}
          {contacts.data?.length === 0 && <p>Контакты магазина пока не указаны</p>}
          {contacts.data?.map(({ title, href }) => (
            <div className="r5-kit-row" key={href}>
              <ListItem
                title={title}
                href={href}
                size="lg"
                variant="plain"
                value={<></>}
                icon={
                  href.startsWith("tel:") ? (
                    <Phone size={22} />
                  ) : /t\.me|telegram/.test(href) ? (
                    <Send size={22} />
                  ) : (
                    <ExternalLink size={22} />
                  )
                }
              />
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
