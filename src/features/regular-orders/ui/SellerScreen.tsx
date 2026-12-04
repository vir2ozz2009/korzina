import { Repeat2 } from "lucide-react";
import { useRef, useState } from "react";
import { Screen } from "../../../app/shell/Screen";
import { SellerTabs } from "../../../app/shell/SellerTabs";
import { useToast } from "../../../app/shell/ToastProvider";
import type { Permission } from "../../../shared/contracts/auth";
import { HttpError } from "../../../shared/http-error";
import { fromBasisPoints, toBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { Input } from "../../../ui/Input";
import { ListItem } from "../../../ui/ListItem";
import { Switch } from "../../../ui/Switch";
import { CabinetLogin, useCabinet, useCatalogNav } from "../../seller";
import { useRegularSeller, useSaveRegular } from "../api";
import { ActiveOrders, Forecast } from "./SellerReads";

export function RegularSellerEntry({ store, account, open }: { store: string; account: string; open: () => void }) {
  const query = useRegularSeller(store, account);
  return (
    <ListItem
      title="Регулярные заказы"
      subtitle={
        query.isError ? "Не удалось загрузить" : query.data ? `Регулярных покупателей: ${query.data.count}` : undefined
      }
      icon={<Repeat2 size={22} />}
      onClick={open}
    />
  );
}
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
        header={<Header title={login ? "Вход" : "Регулярные заказы"} />}
        state={login ? undefined : { query: cabinet }}
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (current.role !== "owner" && current.teamRole !== "manager")
    return (
      <Screen template="form" header={<Header title="Регулярные заказы" />}>
        <Card>Нет доступа</Card>
      </Screen>
    );
  return (
    <SellerData
      key={`${current.id}:${cabinet.data?.telegramId}`}
      store={current.slug}
      account={String(cabinet.data?.telegramId)}
      permissions={current.permissions}
    />
  );
}
function SellerData({ store, account, permissions }: { store: string; account: string; permissions?: Permission[] }) {
  const query = useRegularSeller(store, account),
    nav = useCatalogNav(store);
  const header = <Header title="Лояльность" onBack={() => nav.leave("/seller/promotions")} />;
  if (!query.data || query.isError)
    return (
      <Screen template="form" header={header} state={{ query }}>
        {null}
      </Screen>
    );
  return <Editor {...{ store, account, permissions }} data={query.data} />;
}
type Data = NonNullable<ReturnType<typeof useRegularSeller>["data"]>;
function Editor({
  store,
  account,
  permissions,
  data,
}: {
  store: string;
  account: string;
  permissions?: Permission[];
  data: Data;
}) {
  const [draft, setDraft] = useState<{ active: boolean; percentage: string }>(),
    [attempt, setAttempt] = useState<{ signature: string; key: string }>();
  const nav = useCatalogNav(store),
    mutation = useSaveRegular(store, account),
    toast = useToast();
  const active = draft?.active ?? data.program.active,
    percentage = draft?.percentage ?? String(fromBasisPoints(data.program.rateBps));
  const rate = toBasisPoints(percentage),
    invalid = !Number.isFinite(Number(percentage.replace(",", "."))) || rate < 0 || rate > 10000;
  const dirty = active !== data.program.active || rate !== data.program.rateBps;
  function save() {
    if (invalid || mutation.isPending) return;
    const input = { active, rateBps: rate, expectedVersion: data.program.version };
    const signature = JSON.stringify(input),
      key = attempt?.signature === signature ? attempt.key : crypto.randomUUID();
    setAttempt({ signature, key });
    mutation.mutate(
      { input, key },
      {
        onSuccess: () => {
          setDraft(undefined);
          toast("Сохранено");
        },
      },
    );
  }
  return (
    <Screen
      template="form"
      header={<Header title="Лояльность" onBack={() => nav.leave("/seller/promotions")} />}
      after={<SellerTabs store={store} permissions={permissions} promotions={data.promotions} />}
      footer={
        dirty && (
          <Button full loading={mutation.isPending} disabled={invalid || (active && !data.telegram)} onClick={save}>
            Сохранить
          </Button>
        )
      }
    >
      <Card className="ro-seller-program">
        <Switch
          label="Регулярные заказы"
          checked={active}
          disabled={(!data.telegram && !active) || mutation.isPending}
          onChange={(e) => setDraft({ active: e.target.checked, percentage })}
        />
        <p className="ro-copy text-meta leading-5 text-muted-foreground">
          Покупатели смогут сделать заказ регулярным в корзине
        </p>
        <div className="ro-seller-settings ro-grid grid gap-3">
          {!data.telegram && (
            <div className="ro-notice grid gap-2 rounded-md bg-status-warning p-3 text-meta leading-5 text-status-warning-foreground">
              <p>Подключите Telegram магазина</p>
              <Button variant="secondary" onClick={() => nav.open("/seller/settings")}>
                Подключить Telegram
              </Button>
            </div>
          )}
          {!data.promotions && (
            <div className="ro-notice grid gap-2 rounded-md bg-status-warning p-3 text-meta leading-5 text-status-warning-foreground">
              <p>Подключите акции, чтобы скидка заработала</p>
              <Button variant="secondary" onClick={() => nav.open("/seller/promotions")}>
                Подключить акции
              </Button>
            </div>
          )}
          <Input
            id="ro-percent"
            label="Скидка на регулярные заказы, %"
            inputMode="decimal"
            value={percentage}
            disabled={mutation.isPending}
            error={invalid ? "Укажите процент от 0 до 100" : undefined}
            onChange={(e) => setDraft({ active, percentage: e.target.value })}
          />
          <p className="ro-copy text-meta leading-5 text-muted-foreground">
            Скидка на следующий заказ, только на товары без скидки. 0 — только напоминания
          </p>
          {mutation.error && (
            <p role="alert" className="text-status-danger-foreground">
              {mutation.error.message}
            </p>
          )}
        </div>
        <p>Регулярных покупателей: {data.count}</p>
        {data.program.active && <Forecast {...{ store, account }} />}
      </Card>
      <ActiveOrders {...{ store, account }} />
    </Screen>
  );
}
