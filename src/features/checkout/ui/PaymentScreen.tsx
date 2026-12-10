import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import type { CheckoutCommand, OrderResult, QuoteResponse } from "../../../shared/contracts/checkout";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { timeChangedMessage } from "../../../shared/receiving-hours";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { useCartRecalculating } from "../../cart";
import { useContact } from "../../contact";
import { InlineReceivingTime, useReceiving, useReceivingTime } from "../../receiving";
import { type Attempt, usePlaceOrder, usePurchaseSummary, useQuote } from "../api";
import { readAttempt, storeAttempt } from "../session";
import { CheckoutContact } from "./CheckoutContact";
import { CheckoutFooter, checkoutStep } from "./CheckoutFooter";
import { CheckoutIssue, cartIssueCodes } from "./CheckoutIssue";
import { CheckoutReceiving } from "./CheckoutReceiving";
import { PaymentHelp, QuoteChange } from "./PaymentExtras";
import { PaymentMethods } from "./PaymentMethods";
import { PurchaseTotals } from "./PurchaseTotals";
import { useCompleteCheckout } from "./useCompleteCheckout";
import { useReceipt } from "./useReceipt";
export function PaymentScreen() {
  const client = useQueryClient();
  const complete = useCompleteCheckout();
  const receiving = useReceiving();
  const contact = useContact();
  const receipt = useReceipt();
  const [method, setMethod] = useState<string | undefined>(() => (receipt.draft?.bound ? "transfer" : undefined));
  const [addressOpen, setAddressOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [attempt, setAttempt] = useState(readAttempt);
  const [before, setBefore] = useState<QuoteResponse>();
  const [failure, setFailure] = useState(attempt ? "Проверьте результат оформления." : "");
  const retried = useRef(false);
  const place = usePlaceOrder(() => {
    retried.current = true;
  });
  const draft = receiving.data;
  const summary = usePurchaseSummary(draft?.revision);
  const timeSelection = useReceivingTime(draft, !attempt);
  const canQuote = !timeSelection.needsTime && !timeSelection.error;
  const timeReady = canQuote && !timeSelection.checking;
  const readyContact = !!(contact.data?.phone || contact.data?.telegramLinked),
    readyReceiving =
      !!draft?.receiving &&
      (draft.receiving.mode !== "delivery" ||
        !draft.requiredDetails.some(
          (field) => draft.receiving?.mode !== "delivery" || !draft.receiving[field]?.trim(),
        ));
  const query = useQuote(draft?.revision, contact.data, !attempt && readyReceiving && timeReady);
  const quote = query.data;
  const lastQuote = useRef<QuoteResponse | undefined>(undefined);
  useEffect(() => {
    const previous = lastQuote.current ?? receipt.draft?.quote;
    if (
      previous &&
      quote &&
      previous.quoteRevision !== quote.quoteRevision &&
      (previous.totalMinor !== quote.totalMinor ||
        JSON.stringify(previous.paymentSettings) !== JSON.stringify(quote.paymentSettings))
    )
      setBefore(previous);
    if (quote) lastQuote.current = quote;
  }, [quote, receipt.draft?.quote]);
  const payment = quote?.paymentSettings ?? summary.data?.paymentSettings;
  const methods =
    payment?.options ??
    payment?.methods.map((id) => ({
      id,
      name: id === "cash" ? "Наличные" : "Перевод",
      requiresReceipt: id === "transfer",
      description: undefined,
      imageSrc: payment.qrSrc,
      instruction: payment.instruction,
      details: undefined,
    }));
  const selected = methods?.find((option) => option.id === method);
  const recalculating = useCartRecalculating();
  const busy = recalculating || !!attempt || place.isPending || receipt.pending;
  const needsAccept = !!(before && quote && before.quoteRevision !== quote.quoteRevision);
  const disabled =
    busy ||
    !readyContact ||
    !selected ||
    needsAccept ||
    query.isFetching ||
    query.isError ||
    (selected?.requiresReceipt && !receipt.draft?.bound);
  async function send(next: Attempt, fresh = false) {
    if (place.isPending) return;
    if (Date.now() - next.startedAt >= 86_400_000) {
      setFailure("Проверьте свои заказы или обратитесь в магазин перед повтором оформления.");
      return;
    }
    retried.current = false;
    setFailure("");
    setAttempt(next);
    storeAttempt(next);
    let order: OrderResult;
    try {
      order = await place.mutateAsync(next);
    } catch (error) {
      if (error instanceof HttpError && error.status < 500 && error.status !== 429) {
        storeAttempt();
        setAttempt(undefined);
        setFailure(error.message);
        if (error.code === "QUOTE_CHANGED" || error.code === "PAYMENT_METHOD_UNAVAILABLE") {
          if (quote) setBefore(quote);
          void query.refetch();
        } else if (error.code === "SLOT_TAKEN") {
          void client.invalidateQueries({ queryKey: ["shop", shopKey, "receiving", "availability"] });
          document.querySelector(".c34-time")?.scrollIntoView({ block: "center" });
        }
      } else {
        setFailure("Результат оформления пока неизвестен. Проверьте ещё раз.");
      }
      return;
    }
    complete(order, fresh && !retried.current);
    receipt.complete();
  }
  function submit() {
    if ((disabled && quote?.totalMinor !== 0) || !quote || !readyContact) return;
    const chosen = quote.totalMinor === 0 ? { id: "cash", requiresReceipt: false } : selected;
    if (!chosen) return;
    const proof = receipt.draft?.proofId;
    const request: CheckoutCommand =
      chosen.id === "cash"
        ? { quoteRevision: quote.quoteRevision, payment: "cash" }
        : {
            quoteRevision: quote.quoteRevision,
            payment: "transfer",
            ...(payment?.options && { methodId: chosen.id }),
            ...(proof && { proofMediaId: proof }),
          };
    void send({ key: crypto.randomUUID(), request, startedAt: Date.now() }, true);
  }
  const error = query.error instanceof HttpError ? query.error : undefined;
  const cartError = error && cartIssueCodes.includes(error.code ?? "");
  const receivingError = error?.code === "SLOT_TAKEN" || error?.code === "VALIDATION";
  const step = checkoutStep({
    cart:
      !!summary.data &&
      (summary.data.shortMinor > 0 ||
        !summary.data.acceptingOrders ||
        !!(summary.data.method && summary.data.unavailable?.[summary.data.method])),
    receiving: readyReceiving,
    time: timeReady,
    noMethods: methods?.length === 0,
    payment: !!selected || quote?.totalMinor === 0,
    receipt: !selected?.requiresReceipt || !!receipt.draft?.bound,
    contact: readyContact,
  });
  return (
    <Screen
      template="checkout"
      contentClassName="c34-checkout"
      header={<Header title="Оформление" />}
      after={
        !attempt && (
          <CheckoutFooter
            step={step}
            amount={quote ? formatMinor(quote.totalMinor, quote.currency) : undefined}
            timeError={!!timeSelection.error}
            disabled={busy || needsAccept || receiving.isPending || contact.isPending || summary.isFetching}
            address={() => setAddressOpen(true)}
            time={() => void timeSelection.retry()}
            login={() => setContactOpen(true)}
            submit={submit}
          />
        )
      }
    >
      {attempt ? (
        <Card role="status">
          <p>{failure || "Проверяем результат…"}</p>
          {failure && (
            <Button full onClick={() => void send(attempt)}>
              Проверить ещё раз
            </Button>
          )}
        </Card>
      ) : (
        <>
          {query.isPending && readyReceiving && (timeReady || timeSelection.checking) && (
            <Card role="status">Проверяем оплату…</Card>
          )}
          {(receiving.isError || contact.isError || (timeReady && query.isError)) && (
            <CheckoutIssue
              message={error?.message ?? "Не удалось проверить оформление"}
              cart={!!cartError}
              receiving={receivingError}
              retry={() => {
                if (receiving.isError) void receiving.refetch();
                else if (contact.isError) void contact.refetch();
                else {
                  void timeSelection.retry();
                  void query.refetch();
                }
              }}
            />
          )}
          {failure && !needsAccept && !query.isError && failure !== timeChangedMessage && (
            <Card role="alert">{failure}</Card>
          )}
          {draft && (
            <>
              <CheckoutReceiving
                data={draft}
                currency={summary.data?.currency ?? quote?.currency ?? "VND"}
                disabled={busy}
                open={addressOpen}
                setOpen={setAddressOpen}
              />
              <InlineReceivingTime data={draft} selection={timeSelection} disabled={busy} />
            </>
          )}
          <PaymentMethods
            quote={quote}
            choices={quote?.totalMinor === 0 ? undefined : methods}
            selected={selected}
            select={setMethod}
            receipt={receipt}
            busy={busy}
            locked={place.isPending || needsAccept || query.isFetching || !quote}
            quoteRevision={quote?.quoteRevision ?? ""}
            amount={quote ? formatMinor(quote.totalMinor, quote.currency) : undefined}
          />
          <CheckoutContact contact={contact.data} busy={busy} open={contactOpen} close={() => setContactOpen(false)} />
          {quote && canQuote && !query.isError && (
            <>
              <PurchaseTotals {...quote} compact />
              {before && needsAccept && (
                <QuoteChange
                  old={before}
                  quote={quote}
                  hasReceipt={!!receipt.draft?.bound}
                  methodId={selected?.id}
                  accept={() => {
                    setBefore(undefined);
                    setFailure("");
                  }}
                />
              )}
            </>
          )}
        </>
      )}
      <PaymentHelp />
    </Screen>
  );
}
