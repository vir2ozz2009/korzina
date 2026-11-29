import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Cart } from "../../../../shared/contracts/cart";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";

type Catalog = { currency: string; variants: { id: string; name: string; productName: string; priceMinor?: number }[] };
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
  const [variant, setVariant] = useState("");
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
    mutationFn: async (): Promise<{
      before: Cart;
      after: Cart;
      excluded: { variantId: string }[];
      exampleProblem: string | null;
    }> =>
      (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers/example"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draft,
            lines: Object.entries(lines ?? {}).map(([variantId, quantity]) => ({ variantId, quantity })),
          }),
        })
      ).json(),
  });
  function change(id: string, quantity: number) {
    setLines((old) => {
      const next = { ...old };
      if (quantity) next[id] = quantity;
      else delete next[id];
      return next;
    });
    example.reset();
  }
  return (
    <div className="space-y-3">
      <p>Пример, не заказ. Текущие цены и доступность могут отличаться от прошлого заказа.</p>
      {source.isError && <p role="status">Не удалось загрузить прежний заказ. Выберите товары вручную.</p>}
      <label className="block">
        Добавить товар{" "}
        <select className="w-full min-h-11" value={variant} onChange={(event) => setVariant(event.target.value)}>
          <option value="">Выберите товар</option>
          {catalog.variants.map((item) => (
            <option key={item.id} value={item.id}>
              {item.productName} · {item.name}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="secondary"
        disabled={!variant || Object.keys(lines ?? {}).length >= 50}
        onClick={() => change(variant, (lines?.[variant] ?? 0) + 1)}
      >
        Добавить
      </Button>
      {Object.entries(lines ?? {}).map(([id, quantity]) => (
        <div key={id} className="flex items-center justify-between gap-2">
          <span>
            {catalog.variants.find((item) => item.id === id)?.productName ?? "Товар недоступен"} · {quantity} шт.
          </span>
          <Button variant="secondary" onClick={() => change(id, 0)}>
            Убрать
          </Button>
        </div>
      ))}
      <Button
        full
        disabled={!Object.keys(lines ?? {}).length}
        loading={example.isPending}
        onClick={() => example.mutate()}
      >
        Рассчитать
      </Button>
      {example.error && <p role="alert">{example.error.message}</p>}
      {example.data && (
        <>
          <p>Без нового предложения: {formatMinor(example.data.before.totalMinor, catalog.currency)}</p>
          <p>С новым предложением: {formatMinor(example.data.after.totalMinor, catalog.currency)}</p>
          {example.data.excluded.length > 0 && <p>Исключено недоступных товаров: {example.data.excluded.length}</p>}
          {example.data.exampleProblem && <p>{example.data.exampleProblem}</p>}
          {example.data.after.lines.map((line) => {
            const previous = source.data?.lines.find((item) => item.variantId === line.variantId);
            return (
              <p key={line.variantId}>
                {line.name} · {formatMinor(line.priceMinor, catalog.currency)}
                {previous && previous.priceMinor !== line.priceMinor ? " · цена изменилась" : ""}
                {!line.available ? " · недоступен" : ""}
              </p>
            );
          })}
        </>
      )}
      <Button full variant="secondary" onClick={back}>
        Вернуться
      </Button>
    </div>
  );
}
