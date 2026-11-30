import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import { defaultShopTimeZone, formatShopDate } from "../../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { useCabinet } from "../../api";
import { useCustomer, useCustomerOffers, useCustomerOrders } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { CustomerContact } from "./CustomerContact";
import { CustomerPurchases } from "./CustomerPurchases";
import { customerOrderDetails } from "./customerDetails";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { permanentSummary } from "./permanent-summary";

export function CustomerScreen() {
  const id = useRouterState({ select: (state) => decodeURIComponent(state.location.pathname.split("/").at(-1) ?? "") });
  return (
    <SellerOrdersShell title="Покупатель" tabs={false}>
      {(store, _money, _account, timeZone) => <CustomerCard store={store} id={id} timeZone={timeZone} />}
    </SellerOrdersShell>
  );
}
function CustomerCard({ store, id, timeZone }: { store: string; id: string; timeZone?: string }) {
  const customer = useCustomer(store, id);
  const toast = useToast();
  const orders = useCustomerOrders(store, id);
  const navigate = useNavigate();
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const cabinet = useCabinet(store);
  const shop = cabinet.data?.current;
  const canManage = shop?.role === "owner" || shop?.teamRole === "manager";
  const canIssue = !!shop?.promotions && canManage;
  const offers = useCustomerOffers(store, id, canManage);
  const [open, setOpen] = useState(false);
  const zone = timeZone ?? defaultShopTimeZone;
  function orderHistory(filter: "all" | "active") {
    rememberCustomerSource(`/seller/customers/${encodeURIComponent(id)}/orders`, currentHref);
    void navigate({ to: "/seller/customers/$id/orders", params: { id }, search: { store, filter } });
  }
  return (
    <QueryBoundary query={customer} template="list">
      {({ customer: person, summary }) => (
        <>
          <CustomerContact person={person} />
          <CustomerPurchases summary={summary} zone={zone} onActive={() => orderHistory("active")} />
          {canManage && person.confirmed && (
            <Button full disabled={!canIssue || !offers.isSuccess} onClick={() => setOpen(true)}>
              Дать скидку
            </Button>
          )}
          {canManage && (
            <Card>
              <h3 className="text-title-3">Личные предложения</h3>
              {offers.data?.items.slice(0, 3).map((offer) => (
                <div key={offer.id}>
                  <ListItem
                    title={`Личное · −${offer.terms.discount.type === "percent" ? `${fromBasisPoints(offer.terms.discount.value)}%` : formatMinor(offer.terms.discount.value, offers.data.currency)} · ${person.displayName}`}
                    subtitle={`${offer.terms.kind === "code" ? "Промокод" : "Автоматически"} · ${offer.goal === "next" ? "Один раз" : "На каждый заказ"} · ${offer.usedCount} применений · ${offer.expiresAt ? `до ${formatShopDate(offer.expiresAt - 1, zone)}` : "без срока"} · ${({ active: "Действует", used: "Использовано", expired: "Истекло", revoked: "Отозвано" } as Record<string, string>)[offer.status] ?? offer.status}`}
                    onClick={() => {
                      rememberCustomerSource(`/seller/personal-offers/${encodeURIComponent(offer.id)}`, currentHref);
                      void navigate({ to: "/seller/personal-offers/$id", params: { id: offer.id }, search: { store } });
                    }}
                  />
                </div>
              ))}
              {offers.isError && (
                <p role="alert">
                  Не удалось загрузить предложения{" "}
                  <Button variant="secondary" onClick={() => void offers.refetch()}>
                    Повторить
                  </Button>
                </p>
              )}
              {offers.isSuccess && !offers.data.items.length && <p>Пока нет личных предложений</p>}
              {!!offers.data?.items.length && (
                <Button
                  full
                  variant="secondary"
                  onClick={() => {
                    rememberCustomerSource("/seller/promotions", currentHref);
                    void navigate({ href: `/seller/promotions?${new URLSearchParams({ store, customerId: id })}` });
                  }}
                >
                  Все
                </Button>
              )}
            </Card>
          )}
          <Card>
            <h3 className="text-title-3">Последние заказы</h3>
            {orders.data?.pages[0].items.slice(0, 3).map((order) => (
              <ListItem
                key={order.number}
                title={`Заказ №${order.number}`}
                subtitle={customerOrderDetails(order, timeZone ?? defaultShopTimeZone)}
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
            {orders.isError && (
              <p role="alert">
                Не удалось загрузить заказы{" "}
                <Button variant="secondary" onClick={() => void orders.refetch()}>
                  Повторить
                </Button>
              </p>
            )}
            <Button
              full
              variant="secondary"
              onClick={() => {
                rememberCustomerSource(`/seller/customers/${encodeURIComponent(id)}/orders`, currentHref);
                void navigate({ to: "/seller/customers/$id/orders", params: { id }, search: { store, filter: "all" } });
              }}
            >
              Все заказы
            </Button>
            <Button
              full
              variant="secondary"
              onClick={() => {
                rememberCustomerSource(`/seller/customers/${encodeURIComponent(id)}/orders`, currentHref);
                void navigate({
                  to: "/seller/customers/$id/orders",
                  params: { id },
                  search: { store, filter: "active" },
                });
              }}
            >
              В работе
            </Button>
            {(shop?.role === "owner" || shop?.permissions.includes("chat")) && summary.totalOrders > 0 && (
              <Button
                full
                variant="secondary"
                onClick={() => {
                  const first = orders.data?.pages[0].items[0];
                  rememberCustomerSource(
                    summary.totalOrders === 1 && first
                      ? `/seller/orders/${first.number}/chat`
                      : `/seller/customers/${encodeURIComponent(id)}/orders`,
                    currentHref,
                  );
                  if (summary.totalOrders === 1 && first)
                    void navigate({
                      to: "/seller/orders/$number/chat",
                      params: { number: String(first.number) },
                      search: { store },
                    });
                  else
                    void navigate({
                      to: "/seller/customers/$id/orders",
                      params: { id },
                      search: { store, filter: "all", mode: "chat" },
                    });
                }}
              >
                Сообщения по заказам
              </Button>
            )}
          </Card>
          {open && (
            <PersonalOfferForm
              store={store}
              id={id}
              recipientName={person.displayName}
              timeZone={timeZone}
              permanent={
                offers.data?.permanent
                  ? {
                      id: offers.data.permanent.id,
                      revision: offers.data.permanent.revision,
                      label: permanentSummary(offers.data.permanent.terms),
                    }
                  : undefined
              }
              close={() => setOpen(false)}
              onIssued={() => toast("Скидка выдана. Покупатель увидит её в профиле")}
            />
          )}
        </>
      )}
    </QueryBoundary>
  );
}
