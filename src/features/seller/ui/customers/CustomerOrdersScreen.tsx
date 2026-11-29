import { useNavigate, useRouterState } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { defaultShopTimeZone, formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { ListItem } from "../../../../ui/ListItem";
import { useCustomerOrders } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";

const stageLabels: Record<string, string> = {
  placed: "Новый",
  accepted: "Принят",
  ready: "Готов",
  handed: "Передан",
  completed: "Выполнен",
  cancelled: "Отменён",
};

export function CustomerOrdersScreen() {
  const location = useRouterState({ select: (state) => state.location });
  const id = decodeURIComponent(location.pathname.split("/").at(-2) ?? "");
  const filter =
    location.search.filter === "active" ||
    location.search.filter === "completed" ||
    location.search.filter === "cancelled"
      ? location.search.filter
      : "all";
  return (
    <SellerOrdersShell title="Заказы покупателя">
      {(store, _money, _account, timeZone) => (
        <History store={store} id={id} filter={filter} chat={location.search.mode === "chat"} timeZone={timeZone} />
      )}
    </SellerOrdersShell>
  );
}
function History({
  store,
  id,
  filter,
  chat,
  timeZone,
}: {
  store: string;
  id: string;
  filter: "all" | "active" | "completed" | "cancelled";
  chat: boolean;
  timeZone?: string;
}) {
  const orders = useCustomerOrders(store, id, filter);
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const navigate = useNavigate();
  return (
    <>
      {chat && <p>Выберите заказ</p>}
      <label className="block">
        Статус{" "}
        <select
          className="min-h-11 w-full"
          value={filter}
          onChange={(event) =>
            void navigate({
              to: "/seller/customers/$id/orders",
              params: { id },
              search: { store, filter: event.target.value as typeof filter, mode: chat ? "chat" : undefined },
              replace: true,
            })
          }
        >
          <option value="all">Все</option>
          <option value="active">В работе</option>
          <option value="completed">Выполнены</option>
          <option value="cancelled">Отменены</option>
        </select>
      </label>
      {orders.isPending && <p role="status">Загружаем заказы…</p>}
      {orders.isError && (
        <p role="alert">
          Не удалось загрузить заказы. {orders.error.message}
          <Button variant="secondary" onClick={() => void orders.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {orders.data?.pages
        .flatMap((page) => page.items)
        .map((order) => (
          <ListItem
            key={order.number}
            title={`Заказ №${order.number}`}
            subtitle={[
              formatShopTimestamp(order.createdAt, timeZone ?? defaultShopTimeZone),
              stageLabels[order.stage] ?? order.stage,
              order.totalMinor !== undefined && order.currency ? formatMinor(order.totalMinor, order.currency) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            onClick={() => {
              rememberCustomerSource(`/seller/orders/${order.number}${chat ? "/chat" : ""}`, currentHref);
              void navigate({
                to: chat ? "/seller/orders/$number/chat" : "/seller/orders/$number",
                params: { number: String(order.number) },
                search: { store },
              });
            }}
          />
        ))}
      {orders.isSuccess && !orders.data.pages[0].items.length && <p>Заказов нет</p>}
      {orders.hasNextPage && (
        <Button
          full
          variant="secondary"
          loading={orders.isFetchingNextPage}
          onClick={() => void orders.fetchNextPage()}
        >
          Показать ещё
        </Button>
      )}
    </>
  );
}
