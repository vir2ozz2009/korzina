import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { useToast } from "../../../../app/shell/ToastProvider";
import { defaultShopTimeZone, formatShopDate, formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { useCabinet } from "../../api";
import { useCustomer, useCustomerOffers, useCustomerOrders, useRevokePersonalOffer } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { permanentSummary } from "./permanent-summary";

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
  const navigate = useNavigate();
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const cabinet = useCabinet(store);
  const shop = cabinet.data?.current;
  const canManage = shop?.role === "owner" || shop?.teamRole === "manager";
  const canIssue = !!shop?.promotions && canManage;
  const offers = useCustomerOffers(store, id, canManage);
  const revoke = useRevokePersonalOffer(store);
  const [revokeOffer, setRevokeOffer] = useState<{ id: string; revision: number }>();
  const revokeKey = useRef(crypto.randomUUID());
  const [open, setOpen] = useState(false);
  return (
    <QueryBoundary query={customer} template="list">
      {({ customer: person, summary }) => (
        <>
          <Card>
            <h2 className="text-title-2">{person.displayName}</h2>
            <p>{person.phone ?? "Телефон не указан"}</p>
            {person.phone && (
              <Button variant="soft" onClick={() => void navigator.clipboard.writeText(person.phone ?? "")}>
                Скопировать телефон
              </Button>
            )}
            {person.telegramUsername && <p>@{person.telegramUsername}</p>}
            <p>{person.confirmed ? "Telegram подключён" : "Покупатель не подтвердил Telegram"}</p>
            {!person.confirmed && <p>Личные предложения доступны после входа покупателя через Telegram</p>}
          </Card>
          <Card>
            <h3 className="text-title-3">Последние заказы</h3>
            {orders.data?.pages[0].items.slice(0, 3).map((order) => (
              <ListItem
                key={order.number}
                title={`Заказ №${order.number}`}
                subtitle={formatShopTimestamp(order.createdAt, timeZone ?? defaultShopTimeZone)}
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
          <Card>
            <h3 className="text-title-3">Заказы и покупки</h3>
            <p>
              Всего заказов: {summary.totalOrders} · В работе: {summary.inProgress} · Выполнено: {summary.completed}
            </p>
            {summary.money && (
              <>
                <p>Сумма покупок: {formatMinor(summary.money.purchasesMinor, summary.money.currency)}</p>
                <p>
                  Средний чек:{" "}
                  {summary.money.averageMinor === null
                    ? "—"
                    : formatMinor(summary.money.averageMinor, summary.money.currency)}
                </p>
              </>
            )}
            <p>
              Последняя покупка:{" "}
              {summary.lastCompletedAt
                ? formatShopDate(Date.parse(summary.lastCompletedAt), timeZone ?? defaultShopTimeZone)
                : "Ещё не покупал"}
            </p>
            {!summary.historyComplete && <p>История покупок неполная</p>}
          </Card>
          {canManage && (
            <Card>
              <h3 className="text-title-3">Личные предложения</h3>
              {offers.data?.items.map((offer) => (
                <div key={offer.id}>
                  <ListItem
                    title={
                      offer.terms.discount.type === "percent"
                        ? `Скидка ${fromBasisPoints(offer.terms.discount.value)}%`
                        : "Скидка"
                    }
                    subtitle={offer.goal === "next" ? "Один раз" : "На каждый заказ"}
                    onClick={() => {
                      rememberCustomerSource(`/seller/personal-offers/${encodeURIComponent(offer.id)}`, currentHref);
                      void navigate({ to: "/seller/personal-offers/$id", params: { id: offer.id }, search: { store } });
                    }}
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      revoke.reset();
                      revokeKey.current = crypto.randomUUID();
                      setRevokeOffer({ id: offer.id, revision: offer.revision });
                    }}
                  >
                    Отозвать
                  </Button>
                </div>
              ))}
              {offers.isError && <p role="alert">Не удалось загрузить предложения</p>}
              {canIssue && person.confirmed && (
                <Button full disabled={!offers.isSuccess} onClick={() => setOpen(true)}>
                  Дать скидку
                </Button>
              )}
            </Card>
          )}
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
          {revokeOffer && (
            <Sheet
              open
              title="Отозвать скидку?"
              onOpenChange={(value) => {
                if (!value && !revoke.isPending) setRevokeOffer(undefined);
              }}
            >
              <p>Покупатель больше не сможет применить эту скидку.</p>
              {revoke.error && <p role="alert">{revoke.error.message}</p>}
              <Button
                full
                loading={revoke.isPending}
                onClick={() =>
                  revoke.mutate(
                    { ...revokeOffer, key: revokeKey.current },
                    { onSuccess: () => setRevokeOffer(undefined) },
                  )
                }
              >
                Отозвать скидку
              </Button>
              <Button full variant="secondary" disabled={revoke.isPending} onClick={() => setRevokeOffer(undefined)}>
                Отмена
              </Button>
            </Sheet>
          )}
        </>
      )}
    </QueryBoundary>
  );
}
