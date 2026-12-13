import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { useToast } from "../../../app/shell/ToastProvider";
import { savedCompositionConditions } from "../../../shared/composition-conditions";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { OrderLine } from "../../../shared/contracts/order-changes";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { CancelOrderSheet } from "../../orders";
import { useBuyerCompositionQuote, useSaveBuyerComposition } from "../buyer-api";
import { draftEdits, draftFloorBase } from "../buyer-draft";
import { useBuyerEditorNavigation } from "../buyer-navigation";
import { BuyerEditorBlocked } from "./BuyerEditorBlocked";
import { BuyerEditorLines } from "./BuyerEditorLines";
import { BuyerEditorNotice } from "./BuyerEditorNotice";
import { BuyerEditorTotals } from "./BuyerEditorTotals";
import { BuyerPicker } from "./BuyerPicker";
export function BuyerEditor({ order, refresh }: { order: BuyerOrder; refresh: () => Promise<BuyerOrder | undefined> }) {
  const [base, setBase] = useState(order);
  const [draft, setDraft] = useState(order.lines);
  const [picker, setPicker] = useState(false);
  const [lastHint, setLastHint] = useState<string>();
  const [cancel, setCancel] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reviewed, setReviewed] = useState(true);
  const navigate = useNavigate();
  const toast = useToast();
  const send = useSaveBuyerComposition(order.number);
  const input = draftEdits(base, draft);
  const dirty = input.edits.length > 0;
  const quote = useBuyerCompositionQuote(order.number, input, !send.unknown);
  const blocker = useBuyerEditorNavigation({
    dirty: dirty && !saved,
    pending: send.isPending,
    unknown: send.unknown,
    picker,
    closePicker: () => setPicker(false),
  });
  const back = () =>
    void navigate({ to: "/orders/$number", params: { number: String(order.number) }, search: buyerOrderSearch });
  const error = send.error ?? quote.error;
  const access = order.compositionAccess;
  const blocked =
    access?.allowed === false ||
    (error instanceof HttpError &&
      ["ORDER_CLOSED", "ANOTHER_CHANGE_PENDING", "NOT_FOUND", "UNAUTHORIZED", "FORBIDDEN"].includes(error.code ?? ""));
  const locked = send.isPending || send.unknown || blocked;
  const floor = quote.data?.floor ?? base.compositionAccess?.floor;
  function canReduce(line: OrderLine, quantity: number) {
    const next = draft
      .map((item) => (item.variantId === line.variantId ? { ...item, quantity } : item))
      .filter((item) => item.quantity > 0);
    return (
      next.length > 0 &&
      savedCompositionConditions(base).every(
        (condition) => draftFloorBase(base, next, condition.reason) >= condition.amountMinor,
      )
    );
  }
  function minimum(line: OrderLine) {
    if (draft.filter((item) => item.quantity > 0).length === 1 && !floor?.amountMinor) return 0;
    return canReduce(line, Math.max(0, line.quantity - 1)) ? 0 : line.quantity;
  }
  function update(line: OrderLine, quantity: number) {
    if (locked) return;
    const current = draft.find((item) => item.variantId === line.variantId)?.quantity ?? 0;
    if (!quantity && current && draft.filter((item) => item.quantity > 0).length === 1) {
      setLastHint(line.variantId);
      return;
    }
    if (quantity < current && !canReduce(line, quantity)) return;
    setLastHint(undefined);
    setReviewed(true);
    send.reset();
    setDraft((previous) =>
      previous.some((item) => item.variantId === line.variantId)
        ? previous.map((item) => (item.variantId === line.variantId ? { ...item, quantity } : item))
        : [...previous, { ...line, quantity }],
    );
  }
  const completed = (result: BuyerOrder) => {
    setSaved(true);
    toast("Изменения сохранены");
    void navigate({
      to: "/orders/$number",
      params: { number: String(order.number) },
      search: (previous) => ({ ...buyerOrderSearch(previous), changed: result.composition?.id }),
      replace: true,
      ignoreBlocker: true,
    });
  };
  const save = () => {
    if (!quote.data || !reviewed || !dirty || locked) return;
    send.mutate({ ...input, quote: quote.data.quote }, { onSuccess: completed, onError: () => setReviewed(false) });
  };
  const total = quote.data?.totals;
  const cta = total?.topUpMinor
    ? `Сохранить · доплатить ${formatMinor(total.topUpMinor, base.currency)}`
    : total?.refundMinor
      ? `Сохранить · вернём ${formatMinor(total.refundMinor, base.currency)}`
      : "Сохранить изменения";
  const newProducts = draft.some(
    (line) => line.quantity > 0 && !base.lines.some((item) => item.variantId === line.variantId),
  );
  const added = draft.reduce(
    (sum, line) =>
      sum + Math.max(0, line.quantity - (base.lines.find((item) => item.variantId === line.variantId)?.quantity ?? 0)),
    0,
  );
  const header = (
    <Header
      title={picker ? "Добавить товары" : "Изменить заказ"}
      actions={false}
      headingLevel={1}
      background="card"
      onBack={() => (picker ? setPicker(false) : back())}
    />
  );
  return (
    <Screen template="order" className="r5-region" contentClassName="r5-editor" header={header}>
      {(send.unknown && !send.isPending) || blocked ? (
        <BuyerEditorBlocked
          number={order.number}
          reason={error?.message ?? access?.reason}
          unknown={send.unknown && !send.isPending}
          check={() => send.mutate(undefined, { onSuccess: completed })}
        />
      ) : (
        <>
          {picker ? (
            <BuyerPicker base={base} draft={draft} update={update} minimum={minimum} />
          ) : (
            <>
              <p className="text-meta text-muted-foreground">Заказ №{base.number}</p>
              {error && (
                <BuyerEditorNotice
                  error={error}
                  retry={async () => {
                    send.reset();
                    if (error instanceof HttpError && error.code === "VERSION_CONFLICT") {
                      const current = await refresh();
                      if (current) setBase(current);
                    } else if (
                      error instanceof HttpError &&
                      error.code === "STOCK_CHANGED" &&
                      error.details &&
                      typeof error.details === "object" &&
                      "variantId" in error.details &&
                      "available" in error.details &&
                      typeof error.details.available === "number"
                    ) {
                      const { variantId, available } = error.details;
                      const line = draft.find((line) => line.variantId === variantId);
                      if (line)
                        update(
                          line,
                          Math.min(
                            999,
                            (base.lines.find((item) => item.variantId === line.variantId)?.quantity ?? 0) + available,
                          ),
                        );
                    } else await quote.refetch();
                    setReviewed(true);
                  }}
                />
              )}
              {!reviewed && !error && (
                <div className="c153-quote-notice space-y-2 rounded-md bg-status-warning p-3 text-meta text-status-warning-foreground">
                  <p>Итог изменился. Проверьте новую сумму</p>
                  <Button
                    full
                    variant="secondary"
                    onClick={async () => {
                      await quote.refetch();
                      setReviewed(true);
                    }}
                  >
                    Проверить новую сумму
                  </Button>
                </div>
              )}
              <BuyerEditorLines
                base={base}
                draft={draft}
                quote={quote}
                locked={locked}
                minimum={minimum}
                update={update}
                canReduce={canReduce}
                lastHint={lastHint}
                onCancel={() => setCancel(true)}
                onPicker={() => setPicker(true)}
              />
              {newProducts && (
                <p className="c153-addition-rule text-caption text-muted-foreground">
                  Новые товары — по текущей цене, без скидок и баллов
                </p>
              )}
              <BuyerEditorTotals base={base} quote={quote.data} />
            </>
          )}
          <StickyFooter floating>
            <div className="c153-footer">
              <Button
                full
                size="xl"
                loading={send.isPending}
                disabled={
                  !picker && (!dirty || !quote.data || quote.isFetching || quote.isError || !reviewed || locked)
                }
                onClick={() => (picker ? setPicker(false) : save())}
              >
                {picker ? `К составу заказа${added > 0 ? ` · +${added}` : ""}` : send.isPending ? "Сохраняем…" : cta}
              </Button>
            </div>
          </StickyFooter>
        </>
      )}
      <Sheet
        open={blocker.status === "blocked" && !picker && !send.isPending && !send.unknown}
        title="Уйти без сохранения?"
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <div className="space-y-3 pb-1">
          <p className="text-meta">Изменения заказа не сохранятся</p>
          <Button full onClick={() => blocker.reset?.()}>
            Остаться
          </Button>
          <Button full variant="secondary" onClick={() => blocker.proceed?.()}>
            Уйти без сохранения
          </Button>
        </div>
      </Sheet>
      {cancel && <CancelOrderSheet order={order} close={() => setCancel(false)} refresh={() => void refresh()} />}
    </Screen>
  );
}
