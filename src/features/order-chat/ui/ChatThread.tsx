import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { writeChatDraft } from "../../../shared/chat-drafts";
import { calendarDate, formatChatDate, shopDateTime } from "../../../shared/datetime";
import { HttpError } from "../../../shared/http-error";
import { buyerOrderSearch, shopKey, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { useChatHistory, useReadChat } from "../api";
import { ChatComposer } from "./ChatComposer";
import { BalanceCard, eventLabel } from "./ChatEvent";
import { ChatLogin } from "./ChatLogin";
import { ChatPhoto } from "./ChatPhoto";

export function ChatThread({
  number,
  store,
  timeZone = shopTimeZone,
}: {
  number: number;
  store?: string;
  timeZone?: string;
}) {
  const navigate = useNavigate();
  const history = useChatHistory(number, store);
  const { mutate: markRead } = useReadChat(number, store);
  const recorded = useRef(0);
  const scrolled = useRef(false);
  // QueryBoundary can keep the skeleton mounted after the history data arrives.
  const [lastEntry, setLastEntry] = useState<HTMLLIElement | null>(null);
  const latest = history.data?.pages[0]?.entries.at(-1)?.id;
  const current = history.data?.pages[0];
  const own = store ? "seller" : "buyer";
  const draftKey = `${own}:${store ?? shopKey}:${number}`;
  const accessLost = history.error instanceof HttpError && [401, 403].includes(history.error.status);
  const [clock, setClock] = useState(Date.now);
  const closesAt = current?.closesAt;
  const refetch = history.refetch;
  useEffect(() => {
    const refresh = () => {
      setClock(Date.now());
      if (document.visibilityState === "visible") void refetch();
    };
    const timer =
      closesAt && closesAt > Date.now() ? setTimeout(refresh, Math.min(2 ** 31 - 1, closesAt - Date.now())) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [closesAt, refetch]);
  useEffect(() => {
    if (accessLost) writeChatDraft(draftKey);
  }, [accessLost, draftKey]);
  useEffect(() => {
    if (!latest || latest <= recorded.current || accessLost || !lastEntry) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || latest <= recorded.current) return;
        recorded.current = latest;
        observer.disconnect();
        markRead(latest, {
          onError: () => {
            if (recorded.current === latest) recorded.current = 0;
          },
        });
      },
      { threshold: 0.45 },
    );
    observer.observe(lastEntry);
    return () => observer.disconnect();
  }, [latest, accessLost, markRead, lastEntry]);
  useEffect(() => {
    if (!lastEntry || scrolled.current) return;
    lastEntry.scrollIntoView({ block: "nearest" });
    scrolled.current = true;
  }, [lastEntry]);
  if (history.error instanceof HttpError && history.error.code === "AUTH_REQUIRED")
    return <ChatLogin seller={!!store} retry={() => void history.refetch()} />;
  if (!Number.isSafeInteger(number) || number < 1) return <EmptyState title="Переписка недоступна" />;
  const order = (focus?: "composition" | "time", proposal?: string) =>
    void (store
      ? navigate({ to: "/seller/orders/$number", params: { number: String(number) }, search: { store } })
      : navigate({
          to: "/orders/$number",
          params: { number: String(number) },
          search: (previous) => ({ ...buyerOrderSearch(previous), focus, proposal }),
        }));
  return (
    <QueryBoundary query={history} template="feedback">
      {(data) => {
        const entries = Array.from(
          new Map(data.pages.flatMap((page) => page.entries).map((entry) => [entry.id, entry])).values(),
        ).sort((a, b) => a.id - b.id);
        const writable = current?.writable && (!closesAt || Math.max(clock, Date.now()) < closesAt);
        const today = shopDateTime(Date.now(), timeZone).date;
        let day = "";
        return (
          <div className="r5-region r5-chat">
            <div className="chat-layout" data-r5-chat>
              <ol aria-label="История переписки" className="chat-history">
                {history.hasNextPage && (
                  <li>
                    <Button
                      full
                      variant="secondary"
                      loading={history.isFetchingNextPage}
                      onClick={() => void history.fetchNextPage()}
                    >
                      Загрузить предыдущие
                    </Button>
                  </li>
                )}
                {history.isFetchNextPageError && <li role="alert">Не удалось загрузить предыдущие сообщения</li>}
                {!entries.length && (
                  <li>
                    <EmptyState title="Сообщений пока нет" />
                  </li>
                )}
                {entries.map((entry) => {
                  const date = shopDateTime(entry.createdAt, timeZone).date;
                  const divider = date !== day;
                  day = date;
                  return (
                    <li key={entry.id} ref={entry.id === latest ? setLastEntry : undefined} className="local-message">
                      {divider && (
                        <div className={`day ${date === today ? "today" : ""}`}>
                          {date === today
                            ? "Сегодня"
                            : date === calendarDate(today, -1)
                              ? "Вчера"
                              : formatChatDate(entry.createdAt, timeZone, today).split(" · ")[0]}
                        </div>
                      )}
                      {entry.kind === "event" ? (
                        <div className={`chat-event ${entry.pending ? "proposal-event" : ""}`}>
                          <span>
                            {eventLabel[entry.event] ?? "Заказ обновлён"} ·{" "}
                            {shopDateTime(entry.createdAt, timeZone).time}
                          </span>
                          {entry.pending && !store && (
                            <Button
                              className="answer-link"
                              onClick={() =>
                                order(entry.event.startsWith("composition.") ? "composition" : "time", entry.changeId)
                              }
                            >
                              Ответить
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className={`bubble whitespace-pre-wrap ${entry.side === own ? "out" : "in"}`}>
                          {entry.text}
                          {entry.mediaId && <ChatPhoto number={number} mediaId={entry.mediaId} store={store} />}
                          <time dateTime={new Date(entry.createdAt).toISOString()}>
                            {shopDateTime(entry.createdAt, timeZone).time}
                          </time>
                        </div>
                      )}
                    </li>
                  );
                })}
                {current?.balance && (
                  <li>
                    <BalanceCard balance={current.balance} onOrder={() => order()} />
                  </li>
                )}
              </ol>
              {writable ? (
                <ChatComposer key={draftKey} draftKey={draftKey} number={number} store={store} />
              ) : (
                <div className="closed-chat">Заказ завершён — переписка закрыта</div>
              )}
            </div>
          </div>
        );
      }}
    </QueryBoundary>
  );
}
