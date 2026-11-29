import { useRef, useState } from "react";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { calendarDate, defaultShopTimeZone, shopDateTime } from "../../../../shared/datetime";
import { currencyUnit, fromBasisPoints, minorInput, parseMinorInput, toBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Input } from "../../../../ui/Input";
import { Sheet } from "../../../../ui/Sheet";
import { useIssuePersonalOffer, usePersonalOfferCatalog } from "../../customer-api";
import { type BatchSelection, useIssuePersonalBatch, useRetryPersonalBatch } from "../../personal-batch-api";
import { BatchResultView } from "./BatchResultView";
import { DiscardOffer } from "./DiscardOffer";
import { PersonalConditions } from "./PersonalConditions";
import { PersonalExample } from "./PersonalExample";
import { PersonalGoal } from "./PersonalGoal";
import { PersonalIssueButton } from "./PersonalIssueButton";
import { PersonalPeriod } from "./PersonalPeriod";
import { PersonalSummary } from "./PersonalSummary";

export function PersonalOfferForm({
  store,
  id,
  timeZone,
  permanent,
  initial,
  recipientName,
  batch,
  close,
  onIssued,
}: {
  store: string;
  id: string;
  timeZone?: string;
  permanent?: { id: string; revision: number; label: string };
  initial?: { goal: "next" | "permanent"; terms: PromoTerms; currency: string };
  recipientName?: string;
  batch?: { selection: BatchSelection; total: number; eligible: number };
  close: () => void;
  onIssued?: () => void;
}) {
  const issue = useIssuePersonalOffer(store);
  const group = useIssuePersonalBatch(store);
  const retry = useRetryPersonalBatch(store);
  const catalog = usePersonalOfferCatalog(store);
  const [value, setValue] = useState(() =>
    initial
      ? initial.terms.discount.type === "percent"
        ? String(fromBasisPoints(initial.terms.discount.value))
        : minorInput(initial.terms.discount.value, initial.currency)
      : "",
  );
  const [goal, setGoal] = useState<"next" | "permanent">(initial?.goal ?? "next");
  const [kind, setKind] = useState<"automatic" | "code">(initial?.terms.kind ?? "automatic");
  const [period, setPeriod] = useState(initial?.goal === "permanent" ? "none" : "7");
  const [date, setDate] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(initial?.terms.discount.type ?? "percent");
  const [minimum, setMinimum] = useState(() =>
    initial?.terms.minimumMinor ? minorInput(initial.terms.minimumMinor, initial.currency) : "",
  );
  const [cap, setCap] = useState(() =>
    initial?.terms.discount.type === "percent" && initial.terms.discount.capMinor
      ? minorInput(initial.terms.discount.capMinor, initial.currency)
      : "",
  );
  const [scope, setScope] = useState<"all" | "products" | "variants" | "categories">(
    initial?.terms.scope.type ?? "all",
  );
  const [ids, setIds] = useState<string[]>(() =>
    initial && initial.terms.scope.type !== "all" ? initial.terms.scope.ids : [],
  );
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const attempt = useRef<{ value: string; key: string }>(undefined);
  const retryKey = useRef(crypto.randomUUID());
  function resetRetryKey() {
    retryKey.current = crypto.randomUUID();
  }
  const batchResult = retry.data ?? group.data;
  const today = shopDateTime(Date.now(), timeZone ?? defaultShopTimeZone).date;
  const throughDate = period === "none" ? null : period === "custom" ? date : calendarDate(today, Number(period) - 1);
  const percent = toBasisPoints(value);
  const currency = catalog.data?.currency;
  const fixed = currency ? parseMinorInput(value, currency) : undefined;
  const minimumMinor = minimum && currency ? parseMinorInput(minimum, currency) : 0;
  const capMinor = cap && currency ? parseMinorInput(cap, currency) : undefined;
  const valid =
    !!currency &&
    (discountType === "percent"
      ? /^\d+(?:[.,]\d{1,2})?$/u.test(value) && percent > 0 && percent <= 10_000
      : !!fixed && fixed <= 1_000_000_000) &&
    minimumMinor !== undefined &&
    minimumMinor <= 1_000_000_000 &&
    (discountType !== "percent" || !cap || (!!capMinor && capMinor <= 1_000_000_000)) &&
    (scope === "all" || (ids.length > 0 && ids.length <= 50)) &&
    (throughDate === null || throughDate >= today);
  function draft(): PersonalOfferInput {
    return {
      recipientId: id,
      goal,
      kind,
      discount:
        discountType === "percent"
          ? { type: "percent", value: percent, ...(capMinor ? { capMinor } : {}) }
          : { type: "fixed", value: fixed ?? 0 },
      scope: scope === "all" ? { type: "all" } : { type: scope, ids },
      minimumMinor: minimumMinor ?? 0,
      throughDate,
      ...(goal === "permanent" && permanent ? { replaceId: permanent.id, expectedRevision: permanent.revision } : {}),
    };
  }
  function submit() {
    if (!valid || issue.isPending || group.isPending || retry.isPending) return;
    const input = draft();
    const serialized = JSON.stringify(input);
    if (attempt.current?.value !== serialized) attempt.current = { value: serialized, key: crypto.randomUUID() };
    if (batch) {
      const { recipientId: _, ...offer } = input;
      group.mutate({ selection: batch.selection, offer, key: attempt.current.key });
    } else
      issue.mutate(
        { input, key: attempt.current.key },
        {
          onSuccess: () => {
            close();
            onIssued?.();
          },
          onError: () => setConfirmReplace(false),
        },
      );
  }
  return (
    <Sheet
      open
      title={discard ? "Закрыть без выдачи?" : showExample ? "Пример скидки" : "Дать скидку"}
      form
      onBack={showExample ? () => setShowExample(false) : undefined}
      onOpenChange={(open) => {
        if (!open && !issue.isPending && !group.isPending && !retry.isPending) {
          if (dirty && !batchResult) setDiscard(true);
          else close();
        }
      }}
    >
      {discard ? (
        <DiscardOffer close={close} back={() => setDiscard(false)} />
      ) : showExample && catalog.data ? (
        <PersonalExample store={store} draft={draft()} catalog={catalog.data} back={() => setShowExample(false)} />
      ) : batch && batchResult ? (
        <BatchResultView
          store={store}
          result={batchResult}
          retrying={retry.isPending}
          error={retry.error?.message}
          retry={() =>
            retry.mutate(
              { id: batchResult.id, key: retryKey.current },
              {
                onSuccess: resetRetryKey,
              },
            )
          }
          close={close}
        />
      ) : (
        <fieldset
          className="space-y-4"
          disabled={issue.isPending || group.isPending}
          onChange={() => {
            setConfirmReplace(false);
            setDirty(true);
          }}
        >
          <p>Получатель: {batch ? `${batch.total} покупателей` : (recipientName ?? "Покупатель")}</p>
          <label className="block">
            Способ{" "}
            <select
              className="w-full min-h-11"
              value={kind}
              onChange={(event) => {
                const next = event.target.value as typeof kind;
                setKind(next);
                if (next === "code" && goal === "permanent") {
                  setGoal("next");
                  setPeriod("7");
                }
              }}
            >
              <option value="automatic">Автоматически</option>
              {!batch && <option value="code">Промокод</option>}
            </select>
          </label>
          <PersonalGoal
            {...{ goal, setGoal, setKind, setPeriod, setDiscountType, discountType, setValue }}
            kind={kind}
            batch={!!batch}
          />
          <Input
            label="Размер скидки"
            inputMode="decimal"
            unit={discountType === "percent" ? "%" : currency ? currencyUnit(currency) : ""}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <PersonalPeriod {...{ period, setPeriod, today, date, setDate, throughDate }} />
          <PersonalConditions
            {...{ currency, minimum, setMinimum, cap, setCap, discountType, scope, setScope, ids, setIds }}
            catalog={catalog.data}
          />
          {catalog.isError && (
            <p role="alert">
              Не удалось загрузить товары и валюту.{" "}
              <Button variant="secondary" onClick={() => void catalog.refetch()}>
                Повторить
              </Button>
            </p>
          )}
          <PersonalSummary
            name={
              batch
                ? `${batch.total} покупателей; получат предложение ${batch.eligible}`
                : (recipientName ?? "Покупатель")
            }
            {...{ goal, kind, value, discountType, currency, scope, minimum, cap, throughDate }}
          />
          {issue.error && <p role="alert">{issue.error.message}</p>}
          {group.error && <p role="alert">Результат не подтверждён. {group.error.message} Повторите запрос.</p>}
          {!batch && (
            <Button full variant="secondary" disabled={!valid} onClick={() => setShowExample(true)}>
              Посмотреть пример
            </Button>
          )}
          {goal === "permanent" && permanent && <p>Действующая скидка: {permanent.label}. Новая скидка заменит её.</p>}
          {confirmReplace && (
            <p>Подтвердите замену действующей скидки на {value}%. Прежняя скидка будет отозвана при выдаче новой.</p>
          )}
          <PersonalIssueButton
            busy={issue.isPending || group.isPending}
            valid={valid}
            replacing={goal === "permanent" && !!permanent}
            confirmed={confirmReplace}
            submit={() => {
              if (goal === "permanent" && permanent && !confirmReplace) setConfirmReplace(true);
              else submit();
            }}
          />
        </fieldset>
      )}
    </Sheet>
  );
}
