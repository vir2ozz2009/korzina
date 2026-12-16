import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { ChatComposer, ChatLogin, ChatPhoto } from "../../order-chat";
import { useApplicationCommand, useApplicationHistory } from "../api";
import { OfferCard, OfferEditor } from "./ApplicationOffer";

export function ApplicationThread({ id, store }: { id: string; store?: string }) {
  const history = useApplicationHistory(id, store),
    data = history.error && errorKind(history.error) === "access" ? undefined : history.data?.pages[0],
    navigate = useNavigate();
  const close = useApplicationCommand<{ expectedRevision: number }, object>(`applications/${id}/close`, store);
  const read = useApplicationCommand<{ through: number }, object>(`applications/${id}/read`, store);
  const [closing, setClosing] = useState(false),
    [editing, setEditing] = useState(false),
    [last, setLast] = useState<HTMLDivElement | null>(null);
  const seen = useRef(0),
    own = store ? "seller" : "buyer";
  const latest = data?.entries.at(-1)?.id;
  const mark = read.mutate;
  useEffect(() => {
    if (!latest || latest <= seen.current || !last) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          seen.current = latest;
          observer.disconnect();
          mark({ through: latest });
        }
      },
      { threshold: 0.45 },
    );
    observer.observe(last);
    return () => observer.disconnect();
  }, [latest, mark, last]);
  const orderLink = (number: number) =>
    store
      ? void navigate({ to: "/seller/orders/$number", params: { number: String(number) }, search: { store } })
      : void navigate({ to: "/orders/$number", params: { number: String(number) } });
  if (
    history.error &&
    ["UNAUTHORIZED", "AUTH_REQUIRED"].some((code) => "code" in history.error && history.error.code === code)
  )
    return <ChatLogin retry={() => void history.refetch()} seller={!!store} />;
  return (
    <Screen
      template="feedback"
      className="made-order r5-region r5-chat-screen"
      contentClassName="r5-chat-content"
      header={
        <Header
          title={store ? (data?.customerName ?? "Покупатель") : (bootstrap?.name ?? "Магазин")}
          subtitle={data ? `Заявка · ${data.name}` : "Заявка"}
          onTitleClick={() => data && void navigate({ to: "/p/$id", params: { id: data.productId } })}
          actions={
            data?.open ? (
              <button type="button" className="m-chat-close" onClick={() => setClosing(true)}>
                Закрыть
              </button>
            ) : undefined
          }
        />
      }
      state={{ query: history }}
    >
      {data && (
        <>
          <div className="m-chat-history">
            {history.hasNextPage && (
              <Button variant="ghost" loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
                Раньше
              </Button>
            )}
            {[...(history.data?.pages ?? [])]
              .reverse()
              .flatMap((page) => page.entries)
              .map((entry) => {
                if (entry.kind === "offer" && entry.offer)
                  return entry.offer.id === data.offerId && data.open ? (
                    <OfferCard
                      key={entry.id}
                      data={data}
                      offer={entry.offer}
                      seller={!!store}
                      edit={() => setEditing(true)}
                    />
                  ) : (
                    <div key={entry.id} className="historical">
                      <span>
                        {formatMinor(entry.offer.amountMinor, data.currency)} · {entry.offer.description}
                      </span>
                      <small>{data.currentOrder ? "Предложение недействительно" : "Предложение заменено"}</small>
                    </div>
                  );
                if (entry.kind === "message")
                  return (
                    <div key={entry.id} className={`bubble ${entry.side === own ? "out" : "in"}`}>
                      <p>{entry.text}</p>
                      {entry.mediaId && (
                        <ChatPhoto number={0} applicationId={id} mediaId={entry.mediaId} store={store} />
                      )}
                      <small>
                        {new Date(entry.createdAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
                        {entry.side === own && entry.id <= data.otherSeen ? " · Прочитано" : ""}
                      </small>
                    </div>
                  );
                return (
                  <div key={entry.id} className="event">
                    {entry.kind === "ordered" && entry.order ? (
                      <>
                        <p>Оформлен заказ №{entry.order}</p>
                        <Button variant="secondary" onClick={() => orderLink(entry.order as number)}>
                          Открыть заказ
                        </Button>
                      </>
                    ) : entry.kind === "cancelled" ? (
                      <>
                        <p>
                          Заказ №{entry.order} отменён{entry.nextApplication ? "" : ". Договоритесь о новой цене"}
                        </p>
                        {entry.nextApplication && (
                          <Button
                            variant="secondary"
                            onClick={() =>
                              void navigate({
                                to: store ? "/seller/applications/$id" : "/applications/$id",
                                params: { id: entry.nextApplication as string },
                                search: store ? { store } : {},
                              })
                            }
                          >
                            Продолжить в новой заявке
                          </Button>
                        )}
                      </>
                    ) : (
                      "Заявка закрыта. История доступна для чтения"
                    )}
                  </div>
                );
              })}
            <div ref={setLast} />
            {!data.available && <div className="event">Товар недоступен для заказа</div>}
          </div>
          {!data.open ? (
            <div className="read-only">
              {data.currentOrder
                ? "Переписка по заказу — в чате заказа"
                : "Заявка закрыта. История доступна для чтения"}
            </div>
          ) : (
            <div className="m-composer">
              {store && data.available && (
                <Button full variant="secondary" onClick={() => setEditing(true)}>
                  Предложить цену
                </Button>
              )}
              <ChatComposer
                number={0}
                applicationId={id}
                store={store}
                draftKey={`application-message:${store ?? "buyer"}:${id}`}
              />
            </div>
          )}
          {editing && <OfferEditor data={data} store={store} close={() => setEditing(false)} />}
          <Sheet open={closing} title="Закрыть заявку?" onOpenChange={setClosing}>
            {close.error && <p role="alert">{close.error.message}</p>}
            <Button
              full
              loading={close.isPending}
              onClick={() => close.mutate({ expectedRevision: data.revision }, { onSuccess: () => setClosing(false) })}
            >
              Закрыть
            </Button>
            <Button full variant="secondary" onClick={() => setClosing(false)}>
              Оставить
            </Button>
          </Sheet>
        </>
      )}
    </Screen>
  );
}
