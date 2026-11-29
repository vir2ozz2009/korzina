import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Cart } from "../../../../shared/contracts/cart";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Input } from "../../../../ui/Input";
import { ProductRow } from "../../../../ui/ProductRow";
import { Sheet } from "../../../../ui/Sheet";
import { promoMessage } from "../../../cart";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";

type Catalog = { currency: string; variants: { id: string; name: string; productName: string; priceMinor?: number }[] };
type Quote = {
  before: Cart;
  after: Cart;
  excluded: { variantId: string }[];
  exampleProblem: string | null;
  winner?: { label: string } | null;
};
type SourceLine = { variantId: string; quantity: number; priceMinor: number };
export function PersonalExample({
  store,
  draft,
  catalog,
  back,
}: {
  store: string;
  draft: PersonalOfferInput;
  catalog: Catalog;
  back: () => void;
}) {
  const [lines, setLines] = useState<Record<string, number>>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote>();
  const [replacement, setReplacement] = useState<{ code: string; quote: Quote }>();
  const source = useQuery({
    queryKey: ["seller-personal-offers", store, "example-source", draft.recipientId],
    retry: false,
    queryFn: async ({ signal }): Promise<{ lines: SourceLine[] }> => {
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
    mutationFn: async (enteredCode: string | null): Promise<Quote> => {
      const result: Quote = await (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers/example"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draft,
            enteredCode,
            lines: Object.entries(lines ?? {}).map(([variantId, quantity]) => ({ variantId, quantity })),
          }),
        })
      ).json();
      if (enteredCode && ["unknown", "expired", "disabled", "scheduled"].includes(result.after.promo?.reason ?? ""))
        throw new Error(promoMessage(result.after.promo, catalog.currency) ?? "Промокод недоступен");
      return result;
    },
    onSuccess: (result, code) => {
      if (code && appliedCode && code !== appliedCode) setReplacement({ code, quote: result });
      else {
        setAppliedCode(code);
        setQuote(result);
        if (!code) setCodeInput("");
      }
    },
  });
  function change(id: string, quantity: number) {
    setLines((old) => {
      const next = { ...old };
      if (quantity) next[id] = quantity;
      else delete next[id];
      return next;
    });
    setQuote(undefined);
    setReplacement(undefined);
    example.reset();
  }
  return (
    <div className="space-y-3">
      <p>Пример, не заказ · Без расчёта доставки. Текущие цены и доступность могут отличаться от прошлого заказа.</p>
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
                amountMinor={line.totalMinor ?? line.priceMinor * line.quantity}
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
        <Button variant="secondary" full onClick={() => setPickerOpen(true)}>
          Изменить товары
        </Button>
      </Card>
      {draft.kind === "code" && <p>Демонстрационный код: EXAMPLE · не действует в заказе</p>}
      <Input
        label="Промокод"
        value={codeInput}
        onChange={(event) => {
          setCodeInput(event.target.value);
          setReplacement(undefined);
        }}
      />
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={!Object.keys(lines ?? {}).length || !codeInput.trim()}
          loading={example.isPending}
          onClick={() => example.mutate(codeInput.trim().toUpperCase())}
        >
          Применить
        </Button>
        {appliedCode && (
          <Button
            variant="secondary"
            disabled={example.isPending}
            onClick={() => {
              example.mutate(null);
            }}
          >
            Снять
          </Button>
        )}
      </div>
      {replacement && (
        <Card>
          <p>Заменить промокод?</p>
          <p>
            Сейчас: {appliedCode} · {quote && formatMinor(quote.after.totalMinor, catalog.currency)}
          </p>
          <p>
            Новый: {replacement.code} · {formatMinor(replacement.quote.after.totalMinor, catalog.currency)}
          </p>
          <Button variant="secondary" onClick={() => setReplacement(undefined)}>
            Отмена
          </Button>
          <Button
            onClick={() => {
              setAppliedCode(replacement.code);
              setQuote(replacement.quote);
              setReplacement(undefined);
            }}
          >
            Заменить
          </Button>
        </Card>
      )}
      <Button
        full
        disabled={!Object.keys(lines ?? {}).length}
        loading={example.isPending}
        onClick={() => example.mutate(appliedCode)}
      >
        Рассчитать
      </Button>
      {example.error && <p role="alert">{example.error.message}</p>}
      {quote && (
        <>
          {quote.after.promo && promoMessage(quote.after.promo, catalog.currency) && (
            <p role="status">{promoMessage(quote.after.promo, catalog.currency)}</p>
          )}
          <p>Без нового предложения: {formatMinor(quote.before.totalMinor, catalog.currency)}</p>
          <p>С новым предложением: {formatMinor(quote.after.totalMinor, catalog.currency)}</p>
          {quote.after.adjustments.length ? (
            quote.after.adjustments.map((adjustment, index) => (
              <div key={`${adjustment.sourceId}-${adjustment.label}-${JSON.stringify(adjustment.allocations)}`}>
                <p>Применено: {index === 0 ? (quote.winner?.label ?? adjustment.label) : adjustment.label}</p>
                <p>Выгода: {formatMinor(-adjustment.amount, catalog.currency)}</p>
              </div>
            ))
          ) : (
            <p>Применено: Без скидки</p>
          )}
          {quote.excluded.length > 0 && <p>Исключено недоступных товаров: {quote.excluded.length}</p>}
          {quote.exampleProblem && <p>{quote.exampleProblem}</p>}
        </>
      )}
      <Sheet
        open={pickerOpen}
        unmountOnClose
        title="Товары для примера"
        form
        onBack={() => setPickerOpen(false)}
        onOpenChange={(open) => setPickerOpen(open)}
      >
        <div className="space-y-3">
          {catalog.variants.map((item) => (
            <label key={item.id} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={!!lines?.[item.id]}
                disabled={!lines?.[item.id] && Object.keys(lines ?? {}).length >= 50}
                onChange={(event) => change(item.id, event.target.checked ? 1 : 0)}
              />
              {item.productName} · {item.name}
            </label>
          ))}
          <Button full onClick={() => setPickerOpen(false)}>
            Готово
          </Button>
        </div>
      </Sheet>
      <Button full variant="secondary" onClick={back}>
        Вернуться
      </Button>
    </div>
  );
}
