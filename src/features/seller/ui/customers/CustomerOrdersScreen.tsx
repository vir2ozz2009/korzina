import { useNavigate, useRouterState } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";
import { ListItem } from "../../../../ui/ListItem";
import { useCustomer, useCustomerOrders } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { customerOrderDetails } from "./customerDetails";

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
    <SellerOrdersShell title="Заказы покупателя" tabs={false}>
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
  const customer = useCustomer(store, id);
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const navigate = useNavigate();
  return (
    <>
      {chat && <p>Выберите заказ</p>}
      {customer.data && <p>{customer.data.customer.displayName}</p>}
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Статус заказов</legend>
        {(
          [
            ["all", "Все"],
            ["active", "В работе"],
            ["completed", "Выполнены"],
            ["cancelled", "Отменены"],
          ] as const
        ).map(([value, label]) => (
          <Chip
            key={value}
            selected={filter === value}
            onClick={() =>
              void navigate({
                to: "/seller/customers/$id/orders",
                params: { id },
                search: { store, filter: value, mode: chat ? "chat" : undefined },
                replace: true,
              })
            }
          >
            {label}
          </Chip>
        ))}
      </fieldset>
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
            subtitle={customerOrderDetails(order, timeZone ?? defaultShopTimeZone)}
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
