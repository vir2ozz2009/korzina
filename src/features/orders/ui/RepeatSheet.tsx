import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { ProductImage } from "../../../ui/ProductImage";
import { Sheet } from "../../../ui/Sheet";
import { useRepeatOrder, useRepeatPreview } from "../api";

export function RepeatSheet({ number, currency, close }: { number: number; currency: string; close: () => void }) {
  const preview = useRepeatPreview(number, true);
  const repeat = useRepeatOrder(number);
  const navigate = useNavigate();
  const toast = useToast();
  const attempt = useRef({ check: "", key: "" });
  const data = preview.data;
  const canAdd = data?.lines.some(({ quantity }) => quantity > 0);
  const changed = data?.lines.some(
    (line) => line.previousMinor !== line.priceMinor || line.requested !== line.quantity,
  );
  function submit() {
    if (!data || repeat.isPending) return;
    const check = JSON.stringify([data.check, data.expectedCartRevision]);
    if (attempt.current.check !== check) attempt.current = { check, key: crypto.randomUUID() };
    repeat.mutate(
      { check: data.check, expectedCartRevision: data.expectedCartRevision, key: attempt.current.key },
      {
        onSuccess: ({ lines }) => {
          if (lines.some((line) => line.quantity < line.requested)) toast("Доступные товары добавлены в корзину");
          close();
          void navigate({ to: "/cart" });
        },
      },
    );
  }
  return (
    <Sheet
      open
      title="Повторить заказ"
      onOpenChange={(open) => {
        if (!open && !repeat.isPending) close();
      }}
    >
      <div className="r5-region">
        <div className="stack">
          {preview.isFetching && <p role="status">Проверяем цены и наличие…</p>}
          {(preview.isError || repeat.isError) && (
            <p role="alert">{repeat.error?.message ?? "Не удалось проверить заказ"}</p>
          )}
          {changed && <p>Цены и наличие изменились. Проверьте состав.</p>}
          {data && !canAdd && <p>Нет товаров, которые можно добавить</p>}
          {data?.lines.map((line) => (
            <div className="product-line" key={line.variantId}>
              <span className="photo-box size-16">
                <ProductImage image={line.image} alt="" sizes="64px" className="size-full" />
              </span>
              <span className="grow">
                {line.name}
                <small className="muted block">
                  {!line.quantity
                    ? (line.reason ?? "Товар недоступен")
                    : `${line.unit === "1 шт." || line.name.includes(line.unit) ? "" : `${line.unit} · `}${line.quantity < line.requested ? `${line.quantity} из ${line.requested}` : line.quantity} шт.`}
                </small>
                {line.reason && line.productId && (
                  <Button
                    variant="ghost"
                    onClick={() => void navigate({ to: "/p/$id", params: { id: line.productId as string } })}
                  >
                    Открыть товар
                  </Button>
                )}
              </span>
              <span>
                <strong>{formatMinor(line.priceMinor ?? line.previousMinor, currency)}</strong>
                {line.priceMinor !== null && line.priceMinor !== line.previousMinor && (
                  <del className="muted block">{formatMinor(line.previousMinor, currency)}</del>
                )}
              </span>
            </div>
          ))}
          {(preview.isError || repeat.isError) && (
            <Button
              full
              variant="secondary"
              onClick={() => {
                if (repeat.isError && repeat.error?.message !== "Условия изменились. Проверьте товары ещё раз.") {
                  submit();
                  return;
                }
                repeat.reset();
                void preview.refetch();
              }}
            >
              Повторить
            </Button>
          )}
          {canAdd && !repeat.isError && (
            <Button full loading={repeat.isPending} disabled={preview.isFetching} onClick={submit}>
              Добавить в корзину
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
