import { useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { Screen } from "../../../app/shell/Screen";
import { SellerTabs } from "../../../app/shell/SellerTabs";
import type { SellerFavoriteProgram } from "../../../shared/contracts/favorite-product";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { Sheet } from "../../../ui/Sheet";
import { useCatalogNav } from "../../seller";
import { favoriteKey } from "../api";
import { useFavoriteCommand } from "../command";
import { type SellerCommand, sellerRequest, useProgram } from "../seller-api";
import { complete, draftOf, type Fields, fieldsOf, invalidDraft } from "../seller-form";
import { Conditions } from "./Conditions";
import { Feedback } from "./Feedback";
import { LeaveProgram, PendingProgram } from "./LeaveProgram";
import { ProgramSwitch } from "./ProgramSwitch";
import { SellerExample } from "./SellerExample";
import { SellerFields } from "./SellerFields";
import { Heading, PublishSummary } from "./SellerParts";
import { SellerProducts } from "./SellerProducts";
import type { Identity } from "./SellerScreen";
export function SellerEditor({ store, account, permissions, initial }: Identity & { initial: SellerFavoriteProgram }) {
  const client = useQueryClient(),
    nav = useCatalogNav(store),
    q = useProgram(store, account);
  const [program, setProgram] = useState(initial),
    [fields, setFields] = useState(() => fieldsOf(initial)),
    [saved, setSaved] = useState(() => fieldsOf(initial));
  const [names, setNames] = useState<Record<string, string>>(initial.selectedNames ?? {}),
    [advanced, setAdvanced] = useState(false),
    [invalid, setInvalid] = useState(false),
    [message, setMessage] = useState("");
  const [sheet, setSheet] = useState<"products" | "summary" | "disable" | "enable">(),
    [example, setExample] = useState(false);
  const draft = draftOf(fields, program.currency),
    valid = complete(draft);
  const cmd = useFavoriteCommand<SellerCommand, SellerFavoriteProgram>(
    `seller:${store}:${account}`,
    sellerRequest(store),
    (next, command) => {
      setProgram(next);
      if (command.action === "save" || command.action === "publish") {
        setSaved(fieldsOf(next));
        setFields((current) =>
          JSON.stringify(draftOf(current, next.currency)) === JSON.stringify(command.terms) ? fieldsOf(next) : current,
        );
      }
      setSheet(undefined);
      setExample(false);
      setMessage(
        command.action === "save"
          ? next.published
            ? "Черновик сохранён. Опубликованные условия продолжают действовать."
            : "Черновик сохранён. Программа ещё не действует."
          : command.action === "disable"
            ? "Программа отключена."
            : command.action === "enable"
              ? "Программа действует."
              : "Условия опубликованы. Программа действует.",
      );
      client.setQueryData(["seller-favorite", store, account], next);
      if (command.action !== "save") void client.invalidateQueries({ queryKey: favoriteKey });
    },
  );
  const dirty = JSON.stringify(saved) !== JSON.stringify(fields);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty || cmd.busy,
    enableBeforeUnload: dirty || cmd.busy,
    withResolver: true,
  });
  const busy = cmd.busy || !!cmd.pending || cmd.conflict || cmd.denied || cmd.wait;
  const patch = (change: Partial<Fields>) => {
    setFields((prev) => ({ ...prev, ...change }));
    setMessage("");
  };
  const show = (action: "example" | "summary") => {
    setInvalid(true);
    if (!valid) {
      setAdvanced(true);
      return;
    }
    if (action === "example") setExample(true);
    else setSheet("summary");
  };
  const submit = (action: SellerCommand["action"]) => {
    if (busy) return;
    if (action === "publish" && !valid) return;
    if (action === "save" && invalidDraft(fields, draft)) {
      setAdvanced(true);
      setInvalid(true);
      return;
    }
    const input = {
      action,
      expectedRevision: program.revision,
      ...((action === "save" || action === "publish") && { terms: draft }),
    } as SellerCommand;
    void cmd.perform(input);
  };
  const notices = cmd.pending ? (
    <PendingProgram disabled={cmd.wait || cmd.denied} busy={cmd.busy} check={() => void cmd.perform()}>
      Результат не подтверждён
    </PendingProgram>
  ) : cmd.error ? (
    <Feedback
      error={cmd.error}
      label={cmd.conflict ? "Проверить актуальные условия" : "Проверить результат"}
      retry={() =>
        void q.refetch().then((r) => {
          if (r.data && !r.error) {
            setProgram(r.data);
            cmd.clear(true);
          }
        })
      }
    />
  ) : null;
  const leave = (
    <LeaveProgram
      blocked={blocker.status === "blocked"}
      busy={cmd.busy}
      reset={blocker.reset}
      proceed={blocker.proceed}
    />
  );
  const tabs = <SellerTabs store={store} permissions={permissions} />;
  if (example && valid)
    return (
      <>
        <SellerExample
          {...{ store, account, tabs, busy, notices }}
          program={{ ...program, selectedNames: names }}
          terms={draft}
          publish={() => submit("publish")}
          back={() => setExample(false)}
        />
        {leave}
      </>
    );
  return (
    <Screen
      template="form"
      after={tabs}
      header={<Header title="Любимый товар" onBack={() => nav.leave("/seller/promotions")} />}
      footer={
        <Button full size="lg" disabled={busy} onClick={() => show("summary")}>
          {program.published ? "Опубликовать новые условия" : "Опубликовать"}
        </Button>
      }
    >
      <SellerFields
        f={fields}
        {...{ patch, advanced, invalid, names }}
        currency={program.currency}
        timeZone={program.timeZone}
        choose={() => setSheet("products")}
        toggle={() => setAdvanced((v) => !v)}
      >
        <Heading program={program} />
        {program.published && (
          <p className="favorite-muted">
            Опубликовано: скидка {fromBasisPoints(program.published.rateBps)}% ·{" "}
            {program.published.assortment.mode === "all"
              ? "все подходящие товары"
              : `выбрано товаров: ${program.published.assortment.productIds.length}`}
          </p>
        )}
        {program.published && JSON.stringify(fields) !== JSON.stringify(fieldsOf({ ...program, draft: null })) && (
          <div className="favorite-notice">Изменения ещё не опубликованы</div>
        )}
        {message && (
          <p role="status" className="favorite-muted">
            {message}
          </p>
        )}
      </SellerFields>
      <Card className="favorite-summary">
        <h2 className="text-title-3">Условия для покупателя</h2>
        {valid ? (
          <Conditions terms={draft} {...program} />
        ) : (
          <p className="favorite-muted">Заполните условия программы.</p>
        )}
        <p className="favorite-muted">
          Одна товарная скидка на единицу. Применим наиболее выгодный допустимый итог заказа.
        </p>
      </Card>
      <Button full variant="secondary" disabled={busy} onClick={() => show("example")}>
        Проверить на примере
      </Button>
      <Button full variant="secondary" disabled={busy} onClick={() => submit("save")}>
        Сохранить черновик
      </Button>
      {program.published && (
        <Button
          full
          variant="secondary"
          disabled={busy}
          onClick={() => setSheet(program.status === "active" ? "disable" : "enable")}
        >
          {program.status === "active" ? "Отключить" : "Включить"}
        </Button>
      )}
      {!sheet && notices}
      {sheet === "products" && (
        <SellerProducts
          {...{ store, account }}
          close={() => setSheet(undefined)}
          title="Выберите товары"
          selected={fields.ids}
          onSelect={(id, p) => {
            setNames((prev) => ({ ...prev, [id]: p.name }));
            patch({ ids: fields.ids.includes(id) ? fields.ids.filter((v) => v !== id) : [...fields.ids, id] });
          }}
        />
      )}
      {sheet === "summary" && valid && (
        <Sheet
          open
          title="Публикация программы"
          onOpenChange={(o) => {
            if (!o && !cmd.busy) setSheet(undefined);
          }}
        >
          {notices}
          <PublishSummary
            {...{ ...program, selectedNames: names }}
            terms={draft}
            submit={() => submit("publish")}
            back={() => setSheet(undefined)}
            busy={busy}
          />
        </Sheet>
      )}
      {(sheet === "enable" || sheet === "disable") && (
        <ProgramSwitch
          {...{ sheet, notices, busy, submit }}
          close={() => {
            if (!cmd.busy) setSheet(undefined);
          }}
        />
      )}
      {leave}
    </Screen>
  );
}
