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
import { ContactSheet, PhoneExit, startContactLogin, useContact } from "../../contact";
import { useCashbackBalance } from "../api";
import { cashbackHistoryAmount, cashbackHistoryLabel } from "../history";
import { CashbackMark } from "./CashbackMark";
import { CashbackRules } from "./CashbackRules";

export function CashbackScreen() {
  const contact = useContact();
  const query = useCashbackBalance(!!contact.data?.telegramLinked);
  const [login, setLogin] = useState(false);
  const navigate = useNavigate();
  const data = query.isError && errorKind(query.error) === "access" ? undefined : query.data?.pages[0];
  const history = query.data?.pages.flatMap((page) => page.history) ?? [];
  if (!bootstrap?.features.cashback) return <Navigate to="/profile" replace />;
  return (
    <Screen template="list" header={<Header title="Кэшбэк" />} contentClassName="r1-cashback">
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
          <Button
            full
            onClick={() => {
              startContactLogin();
              setLogin(true);
            }}
          >
            Войти через Telegram
          </Button>
          <PhoneExit />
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
            <h2 className="text-small text-muted-foreground">Доступно</h2>
            <p className="text-display">{formatMinor(data.account.availableMinor, data.account.currency)}</p>
            {data.account.reservedMinor > 0 && (
              <div className="flex justify-between gap-3">
                <span>В заказах зарезервировано</span>
                <span className="shrink-0">{formatMinor(data.account.reservedMinor, data.account.currency)}</span>
              </div>
            )}
            {data.program.status === "paused" && <p>Программа на паузе. Ваш кэшбэк сохранён</p>}
            {data.program.status === "draft" && <p>Программа ещё не опубликована</p>}
            {data.account.correctionMinor > 0 && (
              <p>Вычтем {formatMinor(data.account.correctionMinor, data.account.currency)} из следующих начислений</p>
            )}
          </Card>
          <Card>
            <div className="flex items-center gap-2">
              <CashbackMark />
              <h2 className="text-title-3">Условия программы</h2>
            </div>
            {data.program.published && (
              <>
                <div className="flex justify-between gap-3">
                  <span>Начисляем</span>
                  <strong>{fromBasisPoints(data.program.published.rateBps)}%</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span>Можно списать до</span>
                  <strong>{fromBasisPoints(data.program.published.limitBps)}%</strong>
                </div>
              </>
            )}
            <p>Кэшбэк не сгорает и действует только в этом магазине.</p>
            <p>Доставка не участвует в начислении.</p>
            <p>При списании новый кэшбэк не начисляется.</p>
            <p>Списание доступно только на товары без применённых скидок.</p>
          </Card>
          <CashbackRules />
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
