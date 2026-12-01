import { Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatShopTimestamp } from "../../../shared/datetime";
import { errorKind } from "../../../shared/http-error";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ListItem } from "../../../ui/ListItem";
import { ContactSheet, useContact } from "../../contact";
import { useCashbackBalance } from "../api";
import { cashbackHistoryAmount, cashbackHistoryLabel } from "../history";
import { CashbackMark } from "./CashbackMark";

export function CashbackScreen() {
  const contact = useContact();
  const query = useCashbackBalance(!!contact.data?.telegramLinked);
  const [login, setLogin] = useState(false);
  const navigate = useNavigate();
  const data = query.isError && errorKind(query.error) === "access" ? undefined : query.data?.pages[0];
  const history = query.data?.pages.flatMap((page) => page.history) ?? [];
  if (!bootstrap?.features.cashback) return <Navigate to="/profile" replace />;
  return (
    <Screen template="list" header={<Header title="Кэшбэк" />}>
      {contact.isPending && <Card role="status">Загрузка…</Card>}
      {contact.isError && (
        <Card role="alert">
          <p>Не удалось проверить вход</p>
          <Button onClick={() => void contact.refetch()}>Повторить</Button>
        </Card>
      )}
      {contact.data && !contact.data.telegramLinked && (
        <Card>
          <p>Войдите, чтобы копить и списывать кэшбэк</p>
          <Button full onClick={() => setLogin(true)}>
            Войти через Telegram
          </Button>
        </Card>
      )}
      {contact.data?.telegramLinked && query.isPending && <Card role="status">Загрузка кэшбэка…</Card>}
      {query.isError && (
        <Card role="alert">
          <p>Не удалось загрузить. {query.error.message}</p>
          <Button full variant="secondary" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </Card>
      )}
      {data && (
        <>
          <Card>
            <div className="flex items-center gap-2">
              <CashbackMark />
              <h2 className="text-title-3">Доступно</h2>
            </div>
            <p className="text-title-1">{formatMinor(data.account.availableMinor, data.account.currency)}</p>
            {data.account.reservedMinor > 0 && (
              <p>В заказах зарезервировано {formatMinor(data.account.reservedMinor, data.account.currency)}</p>
            )}
            {data.program.status === "paused" && <p>Программа на паузе. Ваш кэшбэк сохранён</p>}
            {data.program.status === "draft" && <p>Программа ещё не опубликована</p>}
            {data.account.correctionMinor > 0 && (
              <p>
                Будущая корректировка {formatMinor(data.account.correctionMinor, data.account.currency)}. Удерживается
                только из новых начислений после возврата товаров.
              </p>
            )}
          </Card>
          <Card>
            <h2 className="text-title-3">Условия</h2>
            {data.program.published && (
              <p>
                Начисление {fromBasisPoints(data.program.published.rateBps)}% · списание до{" "}
                {fromBasisPoints(data.program.published.limitBps)}% от подходящих товаров
              </p>
            )}
            <p>Кэшбэк не сгорает и действует только в этом магазине.</p>
            <p>Начисляется после выполнения и полной оплаты заказа. Доставка не участвует.</p>
            <p>При списании новый кэшбэк не начисляется.</p>
            <p>Списание доступно только на товары без применённых скидок.</p>
          </Card>
          <h2 className="text-title-3">История</h2>
          {!history.length && <Card>Операций пока нет</Card>}
          {history.map((item) => (
            <ListItem
              key={item.id}
              title={cashbackHistoryLabel(item.kind, item.reason)}
              subtitle={`${formatShopTimestamp(item.createdAt, shopTimeZone)} · Заказ №${item.orderNumber}${item.correctionMinor > 0 ? ` · Корректировка ${formatMinor(item.correctionMinor, data.account.currency)}` : ""}`}
              value={`${cashbackHistoryAmount(item.kind, item.amountMinor) > 0 ? "+" : cashbackHistoryAmount(item.kind, item.amountMinor) < 0 ? "−" : ""}${formatMinor(Math.abs(item.amountMinor), data.account.currency)}`}
              onClick={() =>
                void navigate({
                  to: "/orders/$number",
                  params: { number: String(item.orderNumber) },
                  search: buyerOrderSearch,
                })
              }
            />
          ))}
          {query.hasNextPage && (
            <Button
              full
              variant="secondary"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Показать ещё
            </Button>
          )}
        </>
      )}
      <Button full variant="secondary" onClick={() => void navigate({ to: "/" })}>
        В магазин
      </Button>
      <ContactSheet
        mode={login ? "telegram" : undefined}
        close={() => {
          setLogin(false);
          void contact.refetch();
        }}
      />
    </Screen>
  );
}
