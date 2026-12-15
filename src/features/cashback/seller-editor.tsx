import { Screen } from "../../app/shell/Screen";
import { SellerTabs } from "../../app/shell/SellerTabs";
import type { Permission } from "../../shared/contracts/auth";
import type { CashbackProgram } from "../../shared/contracts/cashback";
import { fromBasisPoints } from "../../shared/money";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Dialog } from "../../ui/Dialog";
import { Header } from "../../ui/Header";
import { Input } from "../../ui/Input";
import { Sheet } from "../../ui/Sheet";
import { SellerCashbackExample } from "./seller-example";
import { useSellerCashbackEditor } from "./seller-state";
import {
  ProgramConditions,
  ProgramStatus,
  parsePercent,
  percentMessage,
  programCaption,
  TermsSummary,
} from "./seller-terms";
import { CashbackMark } from "./ui/CashbackMark";

export function SellerCashbackEditor({
  store,
  account,
  program: initial,
  permissions,
  back,
}: {
  store: string;
  account: string;
  program: CashbackProgram;
  permissions?: Permission[];
  back?: () => void;
}) {
  const {
    nav,
    program,
    fields,
    setFields,
    validating,
    panel,
    setPanel,
    example,
    setExample,
    busy,
    pending,
    recover,
    error,
    message,
    conflict,
    denied,
    form,
    publishButton,
    blocker,
    validate,
    save,
    refresh,
    label,
    changed,
  } = useSellerCashbackEditor(store, account, initial);
  const notices = (
    <>
      {pending && (
        <Card role="status">
          <p>Результат предыдущего запроса ещё не подтверждён. Проверьте его перед новым изменением.</p>
          <Button full variant="secondary" loading={busy} onClick={() => void recover()}>
            Проверить результат
          </Button>
        </Card>
      )}
      {error && !pending && (
        <Card role="alert">
          <p>{error}</p>
          {(conflict || error) && (
            <Button variant="secondary" onClick={() => void refresh()}>
              {conflict ? "Проверить актуальные условия" : "Проверить результат"}
            </Button>
          )}
        </Card>
      )}
      {message && (
        <p role="status" className="text-small text-muted-foreground">
          {message}
        </p>
      )}
    </>
  );
  if (denied)
    return (
      <Screen template="form" header={<Header title="Кэшбэк" onBack={() => nav.leave("/seller/promotions", true)} />}>
        <Card>Нет доступа. Настройки доступны владельцу и управляющему.</Card>
      </Screen>
    );
  if (example)
    return (
      <SellerCashbackExample
        store={store}
        terms={example}
        publish={() => void save("publish")}
        label={label}
        busy={busy || conflict || !!pending}
        back={() => setExample(undefined)}
        notices={notices}
      />
    );
  return (
    <Screen
      template="form"
      after={!back && <SellerTabs store={store} permissions={permissions} />}
      header={<Header title="Кэшбэк" onBack={back ?? (() => nav.leave("/seller/promotions"))} />}
      footer={
        <Button
          ref={publishButton}
          full
          size="lg"
          disabled={busy || conflict || !!pending}
          onClick={() => {
            if (validate()) setPanel("summary");
          }}
        >
          {label}
        </Button>
      }
    >
      <Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-title-3">
            <CashbackMark />
            Кэшбэк
          </h2>
          <ProgramStatus program={program} />
        </div>
        <p className="text-small text-muted-foreground">{programCaption(program)}</p>
        <fieldset ref={form} disabled={busy || !!pending} className="space-y-3">
          <Input
            label="Начислять, %"
            inputMode="decimal"
            value={fields.rate}
            onChange={(e) => setFields({ ...fields, rate: e.target.value })}
            error={validating && parsePercent(fields.rate) === undefined ? percentMessage : undefined}
          />
          <Input
            label="Можно списать до, %"
            hint="От суммы товаров после скидок"
            inputMode="decimal"
            value={fields.limit}
            onChange={(e) => setFields({ ...fields, limit: e.target.value })}
            error={validating && parsePercent(fields.limit) === undefined ? percentMessage : undefined}
          />
        </fieldset>
        {changed && (
          <p role="status" className="rounded-lg bg-primary-soft p-3 text-small">
            Изменения ещё не опубликованы. Покупки используют прежние условия.
          </p>
        )}
        {program.published && (
          <p className="text-small text-muted-foreground">
            Опубликовано: {fromBasisPoints(program.published.rateBps)}% начисления · до{" "}
            {fromBasisPoints(program.published.limitBps)}% списания
          </p>
        )}
      </Card>
      <Card>
        <h2 className="text-title-3">Условия для покупателя</h2>
        <ProgramConditions />
      </Card>
      <Button
        full
        variant="secondary"
        disabled={busy || !!pending}
        onClick={() => {
          const terms = validate();
          if (terms) setExample(terms);
        }}
      >
        Проверить на примере
      </Button>
      <Button
        full
        variant="secondary"
        loading={busy}
        disabled={conflict || !!pending}
        onClick={() => void save("save")}
      >
        Сохранить черновик
      </Button>
      {program.published && (
        <Button
          full
          variant="secondary"
          disabled={busy || conflict || !!pending}
          onClick={() => setPanel(program.status === "paused" ? "resume" : "pause")}
        >
          {program.status === "paused" ? "Возобновить программу" : "Приостановить программу"}
        </Button>
      )}
      {notices}
      <Sheet
        open={!!panel}
        title={
          panel === "summary"
            ? "Условия программы"
            : panel === "pause"
              ? "Приостановить программу?"
              : "Возобновить программу?"
        }
        returnFocus={publishButton}
        onOpenChange={(open) => {
          if (!open && !busy) setPanel(undefined);
        }}
      >
        <div className="space-y-3">
          {panel === "summary" && parsePercent(fields.rate) && parsePercent(fields.limit) && (
            <TermsSummary
              terms={{ rateBps: parsePercent(fields.rate) ?? 0, limitBps: parsePercent(fields.limit) ?? 0 }}
            />
          )}
          {panel === "pause" && (
            <p>
              Новые покупки не смогут копить и списывать кэшбэк. Баланс, история и обязательства старых заказов
              сохранятся.
            </p>
          )}
          {panel === "resume" && <p>Снова будут действовать опубликованные условия программы.</p>}
          <Button
            full
            loading={busy}
            disabled={conflict || !!pending}
            onClick={() => void save(panel === "summary" ? "publish" : (panel ?? "publish"))}
          >
            {panel === "summary" ? label : panel === "pause" ? "Приостановить" : "Возобновить"}
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      </Sheet>
      <Dialog
        open={blocker.status === "blocked"}
        title="Выйти без сохранения?"
        description="Введённые изменения будут потеряны."
        confirm="Отбросить изменения"
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
        onConfirm={() => blocker.proceed?.()}
      />
    </Screen>
  );
}
