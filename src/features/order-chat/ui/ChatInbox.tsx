import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, MessageCircle } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { ApplicationChatSummary, OrderChatSummary } from "../../../shared/contracts/order-chat";
import { formatChatDate, shopDateTime } from "../../../shared/datetime";
import { HttpError } from "../../../shared/http-error";
import { buyerOrderSearch, shopKey, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { ProductImage } from "../../../ui/ProductImage";
import { StatusPill } from "../../../ui/StatusPill";

import { buyerStageLabel } from "../../orders";
import { useChatList } from "../api";
import { eventLabel } from "./ChatEvent";
import { ChatLogin } from "./ChatLogin";
import { useInboxDate } from "./useInboxDate";

const views = new Map<string, { expanded: boolean; filter: "all" | "waiting" }>();
export function ChatInbox({ store, timeZone = shopTimeZone }: { store?: string; timeZone?: string }) {
  const scope = `${store ?? shopKey}:${buyerSessionEpoch()}`;
  const [view, setView] = useState(() => views.get(scope) ?? { expanded: false, filter: "all" as const });
  const update = (next: typeof view) => {
    views.set(scope, next);
    setView(next);
  };
  const navigate = useNavigate();
  const query = useChatList(store, view.filter);
  const today = useInboxDate(timeZone, !store);
  if (query.error instanceof HttpError && query.error.code === "AUTH_REQUIRED")
    return <ChatLogin seller={!!store} retry={() => void query.refetch()} />;
  return (
    <>
      <QueryBoundary query={query} template="list">
        {(data) => {
          const chats = Array.from(
            new Map(
              data.pages
                .flatMap((p) => p.chats)
                .map((chat) => ["applicationId" in chat ? chat.applicationId : chat.number, chat]),
            ).values(),
          );
          const count = data.pages[0]?.closedCount ?? 0;
          const row = (chat: OrderChatSummary | ApplicationChatSummary) => {
            if ("applicationId" in chat)
              return (
                <button
                  type="button"
                  className="message-row"
                  key={chat.applicationId}
                  onClick={() =>
                    void navigate({
                      to: store ? "/seller/applications/$id" : "/applications/$id",
                      params: { id: chat.applicationId as string },
                      search: store ? { store } : {},
                    })
                  }
                >
                  <span className="photo-box size-13">
                    <ProductImage image={chat.image} alt="" sizes="52px" className="size-full" />
                  </span>
                  <span className="message-summary">
                    <span className="message-top">
                      <strong>Заявка</strong>
                      {chat.waiting && <StatusPill tone="warning">Ждёт ответа</StatusPill>}
                    </span>
                    <span className="message-preview">
                      {chat.productName} · {chat.preview}
                    </span>
                  </span>
                  <span className="message-meta">
                    <time>{formatChatDate(chat.lastAt, timeZone, today)}</time>
                    {chat.unread > 0 && <b className="count-badge">{chat.unread}</b>}
                  </span>
                </button>
              );

            const isMessage = chat.previewKind === "message";
            const text = isMessage
              ? `${chat.previewSide === (store ? "seller" : "buyer") ? "Вы: " : ""}${chat.preview}`
              : (eventLabel[chat.preview] ?? chat.preview);
            return (
              <button
                type="button"
                className="message-row"
                key={chat.number}
                onClick={() =>
                  void (store
                    ? navigate({
                        to: "/seller/orders/$number/chat",
                        params: { number: String(chat.number) },
                        search: { store },
                      })
                    : navigate({
                        to: "/orders/$number/chat",
                        params: { number: String(chat.number) },
                        search: buyerOrderSearch,
                      }))
                }
              >
                <span className="photo-box size-13">
                  <ProductImage image={chat.image} alt="" sizes="52px" className="size-full" />
                </span>
                <span className="message-summary">
                  <span className="message-top">
                    <strong>Заказ №{chat.number}</strong>
                    <StatusPill
                      tone={
                        chat.waiting
                          ? "warning"
                          : chat.stage === "placed" || chat.stage === "accepted"
                            ? "primary"
                            : "neutral"
                      }
                    >
                      {chat.waiting
                        ? store
                          ? "Ждёт ответа"
                          : "Нужен ответ"
                        : buyerStageLabel(chat.stage, chat.method)}
                    </StatusPill>
                  </span>
                  <span className="message-preview">{text}</span>
                </span>
                <span className="message-meta">
                  <time>
                    {shopDateTime(chat.lastAt, timeZone).date === today
                      ? formatChatDate(chat.lastAt, timeZone, today)
                      : formatChatDate(chat.lastAt, timeZone, today).split(" · ")[0]}
                  </time>
                  {!!chat.unread && <b className="count-badge">{chat.unread}</b>}
                </span>
              </button>
            );
          };
          return (
            <div className="r5-region">
              <div className="page r5-messages" data-r5-messages>
                {store && (
                  <div className="segments">
                    <button
                      type="button"
                      aria-pressed={view.filter === "waiting"}
                      onClick={() => update({ ...view, filter: "waiting" })}
                    >
                      Ждут ответа
                    </button>
                    <button
                      type="button"
                      aria-pressed={view.filter === "all"}
                      onClick={() => update({ ...view, filter: "all" })}
                    >
                      Все
                    </button>
                  </div>
                )}
                {!chats.length ? (
                  <EmptyState
                    title="Сообщений пока нет"
                    icon={<MessageCircle size={40} />}
                    description={store ? undefined : "Написать магазину можно из карточки заказа."}
                  />
                ) : (
                  <div className="row-group">{chats.filter((c) => c.writable).map(row)}</div>
                )}
                {count > 0 && (
                  <button
                    type="button"
                    className="completed-toggle r5-row r5-card"
                    aria-expanded={view.expanded}
                    onClick={() => update({ ...view, expanded: !view.expanded })}
                  >
                    <span className="grow">Завершённые · {count}</span>
                    <ChevronDown size={18} className={view.expanded ? "rotate-180" : undefined} />
                  </button>
                )}
                {view.expanded && <div className="row-group">{chats.filter((c) => !c.writable).map(row)}</div>}
                {query.hasNextPage && (view.expanded || chats.at(-1)?.writable) && (
                  <Button
                    full
                    variant="secondary"
                    loading={query.isFetchingNextPage}
                    onClick={() => void query.fetchNextPage()}
                  >
                    {query.isFetchNextPageError ? "Повторить" : "Показать ещё"}
                  </Button>
                )}
                {query.isFetchNextPageError && (
                  <p className="pagination-error" role="alert">
                    Не удалось загрузить сообщения
                  </p>
                )}
              </div>
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}
