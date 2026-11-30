import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import { fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ProductRow } from "../../../../ui/ProductRow";
import { promoMessage } from "../../../cart";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
import { PersonalExamplePicker } from "./PersonalExamplePicker";
import { PersonalExampleNotice, type PersonalExampleQuote, PersonalExampleSummary } from "./PersonalExampleSummary";

type Catalog = { currency: string; variants: { id: string; name: string; productName: string; priceMinor?: number }[] };
export function PersonalExample({
  store,
  draft,
  catalog,
  back,
  groupRecipient,
  onPickerOpenChange,
}: {
  store: string;
  draft: PersonalOfferInput;
  catalog: Catalog;
  back: () => void;
  groupRecipient?: { id: string; displayName: string };
  onPickerOpenChange?: (open: boolean) => void;
}) {
  const [lines, setLines] = useState<Record<string, number>>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [quote, setQuote] = useState<PersonalExampleQuote>();
  const generation = useRef(0);
  const source = useQuery({
    queryKey: ["seller-personal-offers", store, "example-source", draft.recipientId],
    retry: false,
    queryFn: async ({ signal }): Promise<{ lines: { variantId: string; quantity: number; priceMinor: number }[] }> => {
      const url = sellerCustomerUrl(store, "personal-offers/example-source");
      url.searchParams.set("recipientId", draft.recipientId);
      return (await sellerHttp(url, { signal, cache: "no-store" })).json();
    },
  });
  useEffect(() => {
    if (source.data && lines === undefined)
      setLines(Object.fromEntries(source.data.lines.map((line) => [line.variantId, line.quantity])));
  }, [source.data, lines]);
  const example = useMutation({
    mutationFn: async ({
      enteredCode,
      selectedLines,
    }: {
      enteredCode: string | null;
      selectedLines: Record<string, number>;
      generation: number;
    }): Promise<PersonalExampleQuote> => {
      const result: PersonalExampleQuote = await (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers/example"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draft,
            enteredCode,
            draftOnly: true,
            lines: Object.entries(selectedLines).map(([variantId, quantity]) => ({ variantId, quantity })),
          }),
        })
      ).json();
      return result;
    },
    onSuccess: (result, request) => {
      if (request.generation === generation.current) setQuote(result);
    },
  });
  const calculate = example.mutate;
  useEffect(() => {
    if (!lines || !Object.keys(lines).length || pickerOpen) return;
    calculate({
      enteredCode: draft.kind === "code" ? "EXAMPLE" : null,
      selectedLines: lines,
      generation: ++generation.current,
    });
  }, [lines, pickerOpen, calculate, draft.kind]);
  function change(id: string, quantity: number) {
    generation.current++;
    setLines((old) => {
      const next = { ...old };
      if (quantity) next[id] = quantity;
      else delete next[id];
      return next;
    });
    setQuote(undefined);
    example.reset();
  }
  return (
    <div className="space-y-3">
      <PersonalExampleNotice groupRecipient={groupRecipient} />
      {source.isError && <p role="status">Не удалось загрузить прежний заказ. Выберите товары вручную.</p>}
      <Card>
        <h2 className="text-title-3">Ваш заказ</h2>
        {quote ? (
          quote.after.lines.map((line) => {
            const previous = source.data?.lines.find((item) => item.variantId === line.variantId);
            return (
              <ProductRow
                key={line.variantId}
                variant="cart"
                name={line.name}
                unit={line.unit}
                image={line.image ?? undefined}
                quantity={line.quantity}
                max={line.stock ?? 999}
                currency={catalog.currency}
                amountMinor={line.priceMinor * line.quantity}
                unavailable={!line.available}
                note={previous && previous.priceMinor !== line.priceMinor ? "Цена изменилась" : undefined}
                onChange={(quantity) => change(line.variantId, quantity)}
                onRemove={() => change(line.variantId, 0)}
              />
            );
          })
        ) : Object.keys(lines ?? {}).length ? (
          Object.entries(lines ?? {}).map(([id, quantity]) => (
            <div key={id} className="flex items-center justify-between gap-2">
              <span>
                {catalog.variants.find((item) => item.id === id)?.productName ?? "Товар недоступен"} · {quantity} шт.
              </span>
              <Button variant="secondary" onClick={() => change(id, 0)}>
                Убрать
              </Button>
            </div>
          ))
        ) : (
          <p>Добавьте товары</p>
        )}
        <Button
          variant="secondary"
          full
          onClick={() => {
            setPickerOpen(true);
            onPickerOpenChange?.(true);
          }}
        >
          Изменить товары
        </Button>
      </Card>
      {quote && (
        <PersonalExampleSummary
          after={quote.after}
          winner={quote.winner}
          currency={catalog.currency}
          discountLabel={
            draft.discount.type === "percent" ? `Скидка ${fromBasisPoints(draft.discount.value)}%` : "Скидка"
          }
        />
      )}
      {draft.kind === "code" && <p>Демонстрационный код: EXAMPLE · не действует в заказе</p>}
      {example.isPending && !quote && <p role="status">Рассчитываем пример…</p>}
      {example.error && <p role="alert">{example.error.message}</p>}
      {quote && (
        <>
          {quote.draftProblem && (
            <p role="status">
              {quote.draftProblem.reason === "regular_price"
                ? "Скидка действует на товары без скидки"
                : promoMessage(quote.draftProblem, catalog.currency)}
            </p>
          )}
          {quote.after.promo && promoMessage(quote.after.promo, catalog.currency) && (
            <p role="status">{promoMessage(quote.after.promo, catalog.currency)}</p>
          )}
          {quote.excluded.length > 0 && <p>Исключено недоступных товаров: {quote.excluded.length}</p>}
          {quote.exampleProblem && <p>{quote.exampleProblem}</p>}
        </>
      )}
      <PersonalExamplePicker
        open={pickerOpen}
        close={() => {
          setPickerOpen(false);
          onPickerOpenChange?.(false);
        }}
        variants={catalog.variants}
        lines={lines}
        change={change}
      />
      <Button full variant="secondary" onClick={back}>
        Вернуться
      </Button>
    </div>
  );
}
