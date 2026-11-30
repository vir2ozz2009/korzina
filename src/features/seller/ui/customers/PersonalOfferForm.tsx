import { useRef, useState } from "react";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { errorKind } from "../../../../shared/http-error";
import { currencyUnit, minorInput, parseMinorInput, toBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Input } from "../../../../ui/Input";
import { Sheet } from "../../../../ui/Sheet";
import { useIssuePersonalOffer, usePersonalOfferCatalog } from "../../customer-api";
import { type BatchSelection, useIssuePersonalBatch } from "../../personal-batch-api";
import { DiscardOffer } from "./DiscardOffer";
import { GroupConfirm } from "./GroupConfirm";
import { OfferExample } from "./GroupPersonalExample";
import { OfferBatchResult } from "./OfferBatchResult";
import { OfferFields, offerSheet } from "./OfferFields";
import { offerValidity } from "./offerValidity";
import { PersonalConditions } from "./PersonalConditions";
import { PersonalGoal, useOfferBasics } from "./PersonalGoal";
import { PersonalFormActions } from "./PersonalIssueButton";
import { PersonalMethod } from "./PersonalMethod";
import { PersonalPeriod, useOfferPeriod } from "./PersonalPeriod";
import { useOfferScope } from "./PersonalScope";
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
  visible = true,
  onBack,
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
  visible?: boolean;
  onBack?: () => void;
}) {
  const issue = useIssuePersonalOffer(store);
  const group = useIssuePersonalBatch(store);
  const catalog = usePersonalOfferCatalog(store);
  const { value, setValue, goal, setGoal, kind, setKind } = useOfferBasics(initial);
  const { period, setPeriod, date, setDate, today, throughDate } = useOfferPeriod(
    timeZone,
    initial?.goal === "permanent",
  );
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(initial?.terms.discount.type ?? "percent");
  const [minimum, setMinimum] = useState(() =>
    initial?.terms.minimumMinor ? minorInput(initial.terms.minimumMinor, initial.currency) : "",
  );
  const [cap, setCap] = useState(() =>
    initial?.terms.discount.type === "percent" && initial.terms.discount.capMinor
      ? minorInput(initial.terms.discount.capMinor, initial.currency)
      : "",
  );
  const { scope, setScope, ids, setIds } = useOfferScope(initial);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmGroup, setConfirmGroup] = useState(false);
  const [retryBusy, setRetryBusy] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const attempt = useRef<{ value: string; key: string }>(undefined);
  const batchResult = group.data;
  const unknownGroupResult = !!group.error && errorKind(group.error) === "retry";
  const percent = toBasisPoints(value);
  const currency = catalog.data?.currency;
  const fixed = currency ? parseMinorInput(value, currency) : undefined;
  const minimumMinor = minimum && currency ? parseMinorInput(minimum, currency) : 0;
  const capMinor = cap && currency ? parseMinorInput(cap, currency) : undefined;
  const valid = offerValidity({
    currency,
    discountType,
    value,
    percent,
    fixed,
    minimum: minimumMinor,
    cap,
    capMinor,
    scope,
    ids,
    throughDate,
    today,
  });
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
    if (!valid || issue.isPending || group.isPending) return;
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
  const cancelGroup = () => {
    group.reset();
    setConfirmGroup(false);
  };
  const { title, sheetBack } = offerSheet({
    discard,
    showExample,
    confirmGroup,
    hasResult: !!batchResult,
    unknown: unknownGroupResult,
    onBack,
    closeExample: () => setShowExample(false),
    cancelGroup,
  });
  return (
    <Sheet
      open={visible}
      concealed={showExample && pickerOpen}
      title={title}
      form
      onBack={sheetBack}
      onOpenChange={(open) => {
        if (!open && !issue.isPending && !group.isPending && !retryBusy && !unknownGroupResult) {
          if (dirty && !batchResult) setDiscard(true);
          else close();
        }
      }}
    >
      {discard ? (
        <DiscardOffer close={close} back={() => setDiscard(false)} />
      ) : showExample && catalog.data ? (
        <OfferExample
          {...{ store, onPickerOpenChange: setPickerOpen }}
          draft={draft()}
          selection={batch?.selection}
          catalog={catalog.data}
          back={() => setShowExample(false)}
        />
      ) : batch && batchResult ? (
        <OfferBatchResult store={store} result={batchResult} close={close} busyChanged={setRetryBusy} />
      ) : batch && confirmGroup ? (
        <GroupConfirm
          total={batch.total}
          eligible={batch.eligible}
          value={value}
          unit={discountType === "percent" ? "%" : currency ? currencyUnit(currency) : ""}
          throughDate={throughDate}
          busy={group.isPending}
          error={group.error?.message}
          unknown={unknownGroupResult}
          confirm={submit}
          back={cancelGroup}
        />
      ) : (
        <OfferFields
          disabled={issue.isPending || group.isPending}
          changed={() => {
            setConfirmReplace(false);
            setDirty(true);
          }}
        >
          <Card>
            <p className="text-small text-muted-foreground">Получатель</p>
            <p className="font-medium">{batch ? `${batch.total} покупателей` : (recipientName ?? "Покупатель")}</p>
          </Card>
          <PersonalMethod {...{ kind, setKind, goal, setGoal, setPeriod }} batch={!!batch} />
          <PersonalGoal
            {...{ goal, setGoal, setKind, setPeriod, setDiscountType, discountType, setValue, setCap, currency }}
            kind={kind}
            batch={!!batch}
          />
          <Input
            label="Размер скидки"
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <PersonalPeriod {...{ period, setPeriod, today, date, setDate, throughDate, timeZone }} />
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
            {...{ goal, kind, value, discountType, currency, scope, minimum, cap, throughDate, timeZone, ids }}
            catalog={catalog.data}
          />
          <PersonalFormActions
            issueError={issue.error?.message}
            groupError={group.error?.message}
            groupEligible={batch?.eligible}
            valid={valid}
            busy={issue.isPending || group.isPending}
            permanentLabel={goal === "permanent" ? permanent?.label : undefined}
            {...{ confirmReplace, value }}
            showExample={() => setShowExample(true)}
            issue={() => {
              if (batch) setConfirmGroup(true);
              else if (goal === "permanent" && permanent && !confirmReplace) setConfirmReplace(true);
              else submit();
            }}
          />
        </OfferFields>
      )}
    </Sheet>
  );
}
