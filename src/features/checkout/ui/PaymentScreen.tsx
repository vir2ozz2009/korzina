import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Screen } from "../../../app/shell/Screen";
import type { CheckoutCommand, OrderResult } from "../../../shared/contracts/checkout";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { timeChangedMessage } from "../../../shared/receiving-hours";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { useCartRecalculating } from "../../cart";
import { BuyerCashbackSummary } from "../../cashback";
import { useContact } from "../../contact";
import {
  activeReceiving,
  InlineReceivingTime,
  isReceivingComplete,
  useReceiving,
  useReceivingTime,
} from "../../receiving";
import { type Attempt, usePlaceOrder, usePurchaseSummary, useQuote } from "../api";
import { readAttempt, storeAttempt } from "../session";
import { CheckoutComment } from "./CheckoutComment";
import { CheckoutContact } from "./CheckoutContact";
import { CheckoutFooter, checkoutStep } from "./CheckoutFooter";
import { CheckoutHeader } from "./CheckoutHeader";
import { CheckoutIssue, cartIssueCodes } from "./CheckoutIssue";
import { CheckoutReceiving } from "./CheckoutReceiving";
import { PaymentHelp, QuoteChange } from "./PaymentExtras";
import { PaymentMethods } from "./PaymentMethods";
import { PurchaseTotals } from "./PurchaseTotals";
import { useCompleteCheckout } from "./useCompleteCheckout";
import { useQuoteReview } from "./useQuoteReview";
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
  const [failure, setFailure] = useState(attempt ? "Проверьте результат оформления." : "");
  const retried = useRef(false);
  const place = usePlaceOrder(() => {
    retried.current = true;
  });
  const draft = receiving.data;
  const summary = usePurchaseSummary(draft?.revision);
  const timeSelection = useReceivingTime(draft, !attempt && !receiving.isFetching);
  const canQuote = !timeSelection.needsTime && !timeSelection.error;
  const timeReady = canQuote && !timeSelection.checking;
  const readyContact = !!(contact.data?.phone || contact.data?.telegramLinked);
  const readyReceiving = isReceivingComplete(draft);
  const query = useQuote(draft?.revision, contact.data, !attempt && readyReceiving && timeReady);
  const quote = query.data;
  const { before, setBefore, needsAccept } = useQuoteReview(quote, receipt.draft?.quote);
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
      (!!draft && (!draft.acceptingOrders || !activeReceiving(draft))) ||
      (!!summary.data &&
        (summary.data.shortMinor > 0 ||
          !summary.data.acceptingOrders ||
          !!(summary.data.method && summary.data.unavailable?.[summary.data.method]))),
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
      header={<CheckoutHeader />}
      after={
        !attempt && (
          <CheckoutFooter
            step={step}
            amount={quote ? formatMinor(quote.totalMinor, quote.currency) : undefined}
            timeError={!!timeSelection.error}
            timeEmpty={timeSelection.schedule.data?.days.every((day) => !day.available)}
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
        <section className="c34-checkout-main space-y-3">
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
          {draft?.receiving?.mode === "pickup" && <CheckoutComment data={draft} disabled={busy} />}
          {quote && canQuote && !query.isError && (
            <>
              <PurchaseTotals {...quote} compact />
              {quote.cashback && !quote.cashback.spendMinor && quote.telegramLinked && (
                <BuyerCashbackSummary cashback={quote.cashback} currency={quote.currency} />
              )}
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
          <PaymentHelp />
        </section>
      )}
      {attempt && <PaymentHelp />}
    </Screen>
  );
}
