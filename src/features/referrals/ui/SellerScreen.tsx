import { useRef } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { SellerTabs } from "../../../app/shell/SellerTabs";
import type { Permission } from "../../../shared/contracts/auth";
import { HttpError } from "../../../shared/http-error";
import { currencyDigits, currencyUnit, formatMinor, parseMinorInput } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { Header } from "../../../ui/Header";
import { Input } from "../../../ui/Input";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { StatusPill } from "../../../ui/StatusPill";
import { CabinetLogin, useCabinet, useCatalogNav } from "../../seller";
import { type SellerPage, useSellerReferrals } from "../api";
import { useProgramEditor } from "../seller-state";
import { FriendRows } from "./FriendRows";
import { SellerSummary } from "./SellerSummary";
export function SellerScreen() {
  const nav = useCatalogNav(),
    store = nav.params.get("store") ?? undefined,
    cabinet = useCabinet(store),
    current = cabinet.data?.current,
    tried = useRef(false);
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  if (!current || cabinet.error)
    return (
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : "Бонусы за друзей"} />}
        state={login ? undefined : { query: cabinet }}
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (current.role !== "owner" && current.teamRole !== "manager")
    return (
      <Screen template="form" header={<Header title="Бонусы за друзей" />}>
        <Card>Нет доступа</Card>
      </Screen>
    );
  return (
    <SellerData
      key={`${current.id}:${cabinet.data?.telegramId}`}
      store={current.slug}
      account={cabinet.data?.telegramId ?? ""}
      permissions={current.role === "owner" ? undefined : current.permissions}
    />
  );
}
function SellerData({ store, account, permissions }: { store: string; account: string; permissions?: Permission[] }) {
  const query = useSellerReferrals(store, account, true),
    nav = useCatalogNav(store),
    data = query.data?.pages[0];
  if (!data || (query.error instanceof HttpError && [401, 403].includes(query.error.status)))
    return (
      <Screen
        template="form"
        header={<Header title="Бонусы за друзей" onBack={() => nav.leave("/seller/promotions")} />}
        state={{ query }}
      >
        {null}
      </Screen>
    );
  return <Editor {...{ store, account, permissions, data, query }} />;
}
function Editor({
  store,
  account,
  permissions,
  data,
  query,
}: {
  store: string;
  account: string;
  permissions?: Permission[];
  data: SellerPage;
  query: ReturnType<typeof useSellerReferrals>;
}) {
  const nav = useCatalogNav(store),
    s = useProgramEditor(store, account, data, query.refetch);
  const disabledProgram = !data.promotions || !data.telegram;
  const format = (v: string) => formatMinor(parseMinorInput(v, data.currency) ?? 0, data.currency);
  if (s.denied)
    return (
      <Screen template="form" header={<Header title="Бонусы за друзей" />}>
        <Card>Нет доступа</Card>
      </Screen>
    );
  return (
    <div className="ref-typography">
      <Screen
        template="form"
        header={<Header title="Бонусы за друзей" onBack={() => nav.leave("/seller/promotions")} />}
        after={<SellerTabs store={store} permissions={permissions} promotions={data.promotions} />}
        footer={
          (!s.program.terms || s.dirty) && (
            <Button
              full
              size="lg"
              loading={s.busy}
              disabled={disabledProgram || !!s.pending || s.conflict}
              onClick={() => s.save("save")}
            >
              {s.program.terms ? "Сохранить" : "Включить"}
            </Button>
          )
        }
      >
        <div className="ref-seller space-y-3">
          <Card>
            <div className="flex min-w-0 items-center justify-between gap-3">
              <h2 className="text-title-3">Программа</h2>
              <StatusPill
                tone={disabledProgram ? "warning" : s.program.terms && s.program.active ? "success" : "neutral"}
              >
                {disabledProgram
                  ? "Недоступна"
                  : !s.program.terms
                    ? "Не включена"
                    : s.program.active
                      ? "Действует"
                      : "Пауза"}
              </StatusPill>
            </div>
            {disabledProgram && (
              <div className="rounded-md bg-status-warning p-3 text-small text-status-warning-foreground">
                <p>{!data.promotions ? "Подключите акции" : "Подключите Telegram магазина"}</p>
                {(!permissions || permissions.includes("shop_settings")) && (
                  <button
                    type="button"
                    className="min-h-11 text-left font-semibold text-primary-strong"
                    onClick={() => {
                      s.preserveFields();
                      nav.open("/seller/more", { back: nav.location.href }, false, true);
                    }}
                  >
                    Открыть настройки
                  </button>
                )}
              </div>
            )}
            <fieldset ref={s.form} className="space-y-3" disabled={s.busy || !!s.pending}>
              {["Скидка другу", "Награда пригласившему"].map((label, i) => (
                <Input
                  key={String(label)}
                  id={i ? "inviter-reward" : "friend-discount"}
                  label={label}
                  inputMode={currencyDigits(data.currency) ? "decimal" : "numeric"}
                  unit={currencyUnit(data.currency)}
                  value={s.fields[i]}
                  placeholder="Введите сумму"
                  error={s.invalid[i]}
                  onChange={(e) => s.setFields(s.fields.map((v, n) => (n === i ? e.target.value : v)))}
                />
              ))}
            </fieldset>
            <p className="text-caption leading-4.5 font-normal text-muted-foreground">
              {s.fields.every(Boolean)
                ? `Друг получит скидку ${format(s.fields[0])}. Когда он получит и оплатит заказ, вы выдадите пригласившему скидку ${format(s.fields[1])}.`
                : "Друг получит скидку на заказ. Когда он получит и оплатит заказ, вы выдадите пригласившему скидку."}
            </p>
            {s.program.terms && (
              <p className="text-caption leading-4.5 font-normal text-muted-foreground">
                Новые суммы — для новых приглашений. Ранее обещанные награды сохраняются.
              </p>
            )}
            {s.program.terms && !s.dirty && !disabledProgram && (
              <Button
                variant="secondary"
                full
                loading={s.busy}
                disabled={!!s.pending}
                onClick={() => s.save(s.program.active ? "pause" : "resume")}
              >
                {s.program.active ? "Пауза" : "Включить"}
              </Button>
            )}
          </Card>
          {(s.error || s.pending) && (
            <Card role="alert">
              {s.pending ? "Не удалось подтвердить результат. Проверить" : s.error}
              {s.pending && (
                <Button full variant="secondary" loading={s.busy} onClick={s.recover}>
                  Проверить
                </Button>
              )}
              {s.conflict && (
                <Button variant="secondary" onClick={() => s.confirmVersion(data.program)}>
                  Подтвердить актуальные условия
                </Button>
              )}
            </Card>
          )}
          <QueryBoundary query={{ ...query, data: query.data }} template="list">
            {() => (
              <>
                <SellerSummary data={data} />
                {!data.items.length ? (
                  <Card>
                    <EmptyState title="Пока нет приглашённых" />
                  </Card>
                ) : (
                  <FriendRows
                    items={query.data?.pages.flatMap((p) => p.items) ?? []}
                    currency={data.currency}
                    reward={s.program.terms?.rewardMinor ?? 0}
                    more={!!query.hasNextPage}
                    loading={query.isFetchingNextPage}
                    load={() => void query.fetchNextPage()}
                    openCustomer={(id) => nav.openCustomer(`/seller/customers/${id}`)}
                    openOrder={(number) => nav.open(`/seller/orders/${number}`, { back: nav.location.href })}
                  />
                )}
              </>
            )}
          </QueryBoundary>
          <ListItem
            title="Личные предложения"
            subtitle="Выданные скидки и штатный отзыв"
            onClick={() => nav.openCustomer("/seller/personal-offers")}
          />
        </div>
        <Sheet
          open={s.blocker.status === "blocked"}
          title="Уйти без сохранения?"
          onOpenChange={(open) => {
            if (!open) s.blocker.reset?.();
          }}
        >
          <p>Изменения не сохранятся.</p>
          <Button
            full
            onClick={() => {
              s.discardFields();
              s.blocker.proceed?.();
            }}
          >
            Уйти
          </Button>
          <Button full variant="secondary" onClick={() => s.blocker.reset?.()}>
            Остаться
          </Button>
        </Sheet>
      </Screen>
    </div>
  );
}
