import { Navigate, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatShopDate } from "../../../shared/datetime";
import { errorKind } from "../../../shared/http-error";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ContactSheet, PhoneExit, startContactLogin, useContact } from "../../contact";
import { useCashbackBalance } from "../api";
import { usePendingCashback } from "../balance-api";
import { cashbackHistoryAmount, cashbackHistoryLabel } from "../history";

export function CashbackScreen() {
  const contact = useContact();
  const query = useCashbackBalance(!!contact.data?.telegramLinked);
  const pending = usePendingCashback(!!contact.data?.telegramLinked);
  const [login, setLogin] = useState(false);
  const navigate = useNavigate();
  const data = query.isError && errorKind(query.error) === "access" ? undefined : query.data?.pages[0];
  const history = query.data?.pages.flatMap((page) => page.history) ?? [];
  if (!bootstrap?.features.cashback) return <Navigate to="/profile" replace />;
  return (
    <Screen template="list" header={<Header title="Кэшбэк" />} className="r5-region">
      <div className="page r5-profile-inner">
        {contact.isPending && <Card role="status">Загрузка…</Card>}
        {contact.isError && (
          <Card role="alert">
            <p>Не удалось проверить вход</p>
            <Button onClick={() => void contact.refetch()}>Повторить</Button>
          </Card>
        )}
        {contact.data && !contact.data.telegramLinked && (
          <Card className="r5-card">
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
            <Card className="r5-card">
              <p className="muted">Доступно</p>
              <strong className="balance">{formatMinor(data.account.availableMinor, data.account.currency)}</strong>
              {data.program.status === "paused" && <p>Программа на паузе. Ваш кэшбэк сохранён</p>}
              {data.program.status === "draft" && <p>Программа ещё не опубликована</p>}
              {data.account.correctionMinor > 0 && (
                <p>Вычтем {formatMinor(data.account.correctionMinor, data.account.currency)} из следующих начислений</p>
              )}
              {data.program.published && (
                <>
                  <p>Начислим {fromBasisPoints(data.program.published.rateBps)}% после получения и полной оплаты.</p>
                  <p>Оплатить кэшбэком до {fromBasisPoints(data.program.published.limitBps)}% товаров.</p>
                  <p>
                    {data.account.reservedMinor > 0
                      ? `В заказах зарезервировано ${formatMinor(data.account.reservedMinor, data.account.currency)} · `
                      : ""}
                    При списании начисления нет.
                  </p>
                </>
              )}
            </Card>
            <h2 className="group-title">История</h2>
            {pending.data?.pages
              .flatMap((page) => page.items)
              .map((item) => (
                <Card className="r5-card" key={item.number}>
                  <div className="inline-between">
                    <strong>Заказ №{item.number}</strong>
                    <strong>+{formatMinor(item.earnMinor, item.currency)}</strong>
                  </div>
                  <p className="muted">Ожидается после получения и полной оплаты</p>
                </Card>
              ))}
            {pending.hasNextPage && (
              <Button
                full
                variant="secondary"
                loading={pending.isFetchingNextPage}
                onClick={() => void pending.fetchNextPage()}
              >
                Ещё ожидаемые начисления
              </Button>
            )}
            {pending.isError && (
              <Button onClick={() => void pending.refetch()}>Повторить загрузку ожидаемых начислений</Button>
            )}
            {pending.isPending && (
              <Card className="r5-card" role="status">
                Загрузка ожидаемых начислений…
              </Card>
            )}
            {!history.length && pending.isSuccess && !pending.data.pages.some((page) => page.items.length) && (
              <Card className="r5-card">Операций пока нет</Card>
            )}
            {history.map((item) => (
              <Card className="r5-card" key={item.id}>
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() =>
                    void navigate({
                      to: "/orders/$number",
                      params: { number: String(item.orderNumber) },
                      search: buyerOrderSearch,
                    })
                  }
                >
                  <span className="inline-between">
                    <span>Заказ №{item.orderNumber}</span>
                    <strong>{`${cashbackHistoryAmount(item.kind, item.amountMinor) > 0 ? "+" : cashbackHistoryAmount(item.kind, item.amountMinor) < 0 ? "−" : ""}${formatMinor(Math.abs(item.amountMinor), data.account.currency)}`}</strong>
                  </span>
                  <span className="muted block">
                    {item.kind === "credited" ? "Начислено" : cashbackHistoryLabel(item.kind, item.reason)} ·{" "}
                    {formatShopDate(item.createdAt, shopTimeZone, "long")}
                    {item.correctionMinor > 0
                      ? ` · Корректировка ${formatMinor(item.correctionMinor, data.account.currency)}`
                      : ""}
                  </span>
                </button>
              </Card>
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
      </div>
    </Screen>
  );
}
