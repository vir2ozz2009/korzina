import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { defaultShopTimeZone, formatShopTimestamp } from "../../../../shared/datetime";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Sheet } from "../../../../ui/Sheet";
import { useCabinet } from "../../api";
import {
  useCustomerOffers,
  usePersonalDetail,
  usePersonalEvents,
  usePersonalOfferCatalog,
  useRevokePersonalOffer,
} from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { PersonalDetailCard } from "./PersonalDetailCard";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { permanentSummary } from "./permanent-summary";

export function PersonalDetailScreen() {
  const id = useRouterState({ select: (state) => decodeURIComponent(state.location.pathname.split("/").at(-1) ?? "") });
  return (
    <SellerOrdersShell title="Личное предложение" tabs={false}>
      {(store, _money, _account, timeZone) => <Details store={store} id={id} timeZone={timeZone} />}
    </SellerOrdersShell>
  );
}
function Details({ store, id, timeZone }: { store: string; id: string; timeZone?: string }) {
  const detail = usePersonalDetail(store, id);
  const cabinet = useCabinet(store);
  const navigate = useNavigate();
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const canSeeOrders = cabinet.data?.current?.role === "owner" || cabinet.data?.current?.permissions.includes("orders");
  const events = usePersonalEvents(store, id);
  const revoke = useRevokePersonalOffer(store);
  const [confirm, setConfirm] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const key = useRef(crypto.randomUUID());
  const labels: Record<string, string> = {
    issued: "Выдано",
    revoked: "Отозвано",
    replaced: "Заменено",
    used: "Использовано",
    restored: "Восстановлено",
  };
  return (
    <QueryBoundary query={detail} template="list">
      {(offer) => (
        <>
          <PersonalDetailCard
            store={store}
            offer={offer}
            timeZone={timeZone}
            revoke={() => {
              key.current = crypto.randomUUID();
              revoke.reset();
              setConfirm(true);
            }}
            repeat={() => setRepeat(true)}
          />
          <Card>
            <h3 className="text-title-3">История</h3>
            {events.data?.pages
              .flatMap((page) => page.items)
              .map((event) => (
                <div key={event.id}>
                  <p>
                    {labels[event.type] ?? event.type} · {event.actorLabel} ·{" "}
                    {formatShopTimestamp(event.occurredAt, timeZone ?? defaultShopTimeZone)}
                    {event.orderRef && canSeeOrders && (
                      <Button
                        variant="soft"
                        onClick={() => {
                          rememberCustomerSource(`/seller/orders/${event.orderRef}`, currentHref);
                          void navigate({
                            to: "/seller/orders/$number",
                            params: { number: String(event.orderRef) },
                            search: { store },
                          });
                        }}
                      >
                        Заказ №{event.orderRef}
                      </Button>
                    )}
                    {event.orderTotalMinor !== undefined &&
                      event.orderCurrency &&
                      canSeeOrders &&
                      ` · ${formatMinor(event.orderTotalMinor, event.orderCurrency)}`}
                  </p>
                  <p className="text-small text-muted-foreground">
                    Условия: {permanentSummary(offer.terms, offer.currency, offer.scopeNames)} ·{" "}
                    {event.offerRevision ? `Версия ${event.offerRevision}` : "Версия события не сохранена"}
                  </p>
                </div>
              ))}
            {events.isSuccess && !events.data.pages[0].items.length && <p>История пока пуста</p>}
            {events.isError && (
              <p role="alert">
                Не удалось загрузить историю{" "}
                <Button variant="secondary" onClick={() => void events.refetch()}>
                  Повторить
                </Button>
              </p>
            )}
            {events.hasNextPage && (
              <Button
                variant="secondary"
                full
                loading={events.isFetchingNextPage}
                onClick={() => void events.fetchNextPage()}
              >
                Показать ещё
              </Button>
            )}
          </Card>
          {confirm && (
            <Sheet
              open
              title="Отозвать скидку?"
              onOpenChange={(open) => {
                if (!open && !revoke.isPending) setConfirm(false);
              }}
            >
              <p>Покупатель больше не сможет применить эту скидку.</p>
              {revoke.error && <p role="alert">{revoke.error.message}</p>}
              <Button
                full
                loading={revoke.isPending}
                onClick={() =>
                  revoke.mutate(
                    { id, revision: offer.revision, key: key.current },
                    { onSuccess: () => setConfirm(false) },
                  )
                }
              >
                Отозвать скидку
              </Button>
              <Button full variant="secondary" onClick={() => setConfirm(false)}>
                Отмена
              </Button>
            </Sheet>
          )}
          {repeat && (
            <RepeatForm
              store={store}
              recipientId={offer.recipientId}
              timeZone={timeZone}
              offer={offer}
              close={() => setRepeat(false)}
            />
          )}
        </>
      )}
    </QueryBoundary>
  );
}
function RepeatForm({
  store,
  recipientId,
  timeZone,
  offer,
  close,
}: {
  store: string;
  recipientId: string;
  timeZone?: string;
  offer: NonNullable<ReturnType<typeof usePersonalDetail>["data"]>;
  close: () => void;
}) {
  const offers = useCustomerOffers(store, recipientId, true);
  const catalog = usePersonalOfferCatalog(store);
  if (offers.isPending || catalog.isPending) return <p role="status">Загружаем условия…</p>;
  if (offers.isError || catalog.isError)
    return (
      <p role="alert">
        Не удалось загрузить условия. <Button onClick={close}>Закрыть</Button>
      </p>
    );
  const permanent = offers.data.permanent;
  return (
    <PersonalOfferForm
      store={store}
      id={recipientId}
      recipientName={offer.recipientName}
      timeZone={timeZone}
      initial={{ goal: offer.goal, terms: offer.terms, currency: catalog.data.currency }}
      permanent={
        permanent
          ? {
              id: permanent.id,
              revision: permanent.revision,
              label: permanentSummary(permanent.terms),
            }
          : undefined
      }
      close={close}
    />
  );
}
