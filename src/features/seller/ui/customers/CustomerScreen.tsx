import { useNavigate, useRouterState } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import { defaultShopTimeZone, formatShopDate, formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Avatar } from "../../../../ui/Avatar";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { useCabinet } from "../../api";
import { useCustomer, useCustomerOrders } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { TelegramContact } from "./TelegramContact";

export function CustomerScreen() {
  const id = useRouterState({ select: (state) => decodeURIComponent(state.location.pathname.split("/").at(-1) ?? "") });
  return (
    <SellerOrdersShell title="Покупатель">
      {(store, _money, _account, timeZone) => <CustomerCard store={store} id={id} timeZone={timeZone} />}
    </SellerOrdersShell>
  );
}
function CustomerCard({ store, id, timeZone }: { store: string; id: string; timeZone?: string }) {
  const customer = useCustomer(store, id);
  const toast = useToast();
  const orders = useCustomerOrders(store, id);
  const shop = useCabinet(store).data?.current;
  const navigate = useNavigate();
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const zone = timeZone ?? defaultShopTimeZone;
  function orderHistory(filter: "all" | "active", chat = false) {
    rememberCustomerSource(`/seller/customers/${encodeURIComponent(id)}/orders`, currentHref);
    void navigate({
      to: "/seller/customers/$id/orders",
      params: { id },
      search: { store, filter, mode: chat ? "chat" : undefined },
    });
  }
  return (
    <QueryBoundary query={customer} template="list">
      {({ customer: person, summary }) => (
        <>
          <Card>
            <div className="flex items-center gap-3">
              <Avatar name={person.displayName} />
              <div className="min-w-0">
                <h2 className="text-title-2 wrap-anywhere">{person.displayName}</h2>
                <p className="text-small text-muted-foreground">#{person.id.slice(0, 6)}</p>
                <TelegramContact username={person.telegramUsername} />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>Телефон</span>
              <span>{person.phone ?? "Телефон не указан"}</span>
            </div>
            {person.phone && (
              <Button
                variant="soft"
                onClick={() => {
                  if (!navigator.clipboard) {
                    toast("Не удалось скопировать телефон");
                    return;
                  }
                  void navigator.clipboard.writeText(person.phone ?? "").then(
                    () => toast("Телефон скопирован"),
                    () => toast("Не удалось скопировать телефон"),
                  );
                }}
              >
                Скопировать телефон
              </Button>
            )}
            <p>{person.confirmed ? "Telegram подключён" : "Покупатель не подтвердил Telegram"}</p>
          </Card>
          <Card>
            <h3 className="text-title-3">Покупки</h3>
            {summary.money && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-small text-muted-foreground">Сумма покупок</p>
                  <p className="text-title-2">{formatMinor(summary.money.purchasesMinor, summary.money.currency)}</p>
                </div>
                <div>
                  <p className="text-small text-muted-foreground">Средний чек</p>
                  <p className="text-title-2">
                    {summary.money.averageMinor === null
                      ? "—"
                      : formatMinor(summary.money.averageMinor, summary.money.currency)}
                  </p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 py-3">
              <div>
                <p className="text-small">Всего заказов</p>
                <strong>{summary.totalOrders}</strong>
              </div>
              <div>
                <p className="text-small">Выполнено</p>
                <strong>{summary.completed}</strong>
              </div>
              <button
                type="button"
                className="min-h-11 text-left text-primary-text"
                onClick={() => orderHistory("active")}
              >
                <span className="block text-small">В работе</span>
                <strong>{summary.inProgress}</strong>
              </button>
            </div>
            <p className="text-small text-muted-foreground">
              Последняя покупка:{" "}
              {summary.lastCompletedAt ? formatShopDate(Date.parse(summary.lastCompletedAt), zone) : "Ещё не покупал"}
            </p>
            {!summary.historyComplete && <p>История покупок неполная</p>}
          </Card>
          <Card>
            <h3 className="text-title-3">Последние заказы</h3>
            {orders.data?.pages[0].items.slice(0, 3).map((order) => (
              <ListItem
                key={order.number}
                title={`Заказ №${order.number}`}
                subtitle={formatShopTimestamp(order.createdAt, zone)}
                onClick={() => {
                  rememberCustomerSource(`/seller/orders/${order.number}`, currentHref);
                  void navigate({
                    to: "/seller/orders/$number",
                    params: { number: String(order.number) },
                    search: { store },
                  });
                }}
              />
            ))}
            {orders.isError && <p role="alert">Не удалось загрузить заказы</p>}
            <Button full variant="secondary" onClick={() => orderHistory("all")}>
              Все заказы
            </Button>
            <Button full variant="secondary" onClick={() => orderHistory("active")}>
              В работе
            </Button>
            {(shop?.role === "owner" || shop?.permissions.includes("chat")) && summary.totalOrders > 0 && (
              <Button
                full
                variant="secondary"
                onClick={() => {
                  const first = orders.data?.pages[0].items[0];
                  if (summary.totalOrders === 1 && first) {
                    rememberCustomerSource(`/seller/orders/${first.number}/chat`, currentHref);
                    void navigate({
                      to: "/seller/orders/$number/chat",
                      params: { number: String(first.number) },
                      search: { store },
                    });
                  } else orderHistory("all", true);
                }}
              >
                Сообщения по заказам
              </Button>
            )}
          </Card>
        </>
      )}
    </QueryBoundary>
  );
}
