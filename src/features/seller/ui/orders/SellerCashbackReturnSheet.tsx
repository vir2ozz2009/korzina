import { useState } from "react";
import type { SellerOrder, SellerOrderCommand } from "../../../../shared/contracts/seller-order";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Sheet } from "../../../../ui/Sheet";
import { TextArea } from "../../../../ui/TextArea";

export function SellerCashbackReturnSheet({
  order,
  pending,
  error,
  submit,
  close,
}: {
  order: SellerOrder;
  pending: boolean;
  error?: string;
  submit: (input: SellerOrderCommand) => void;
  close: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const units = order.cashbackReturnUnits ?? [];
  const total = units.filter((unit) => selected.includes(unit.id)).reduce((sum, unit) => sum + unit.spendMinor, 0);
  return (
    <Sheet
      open
      title="Вернуть кэшбэк"
      form
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (selected.length && comment.trim())
            submit({
              action: "returnCashback",
              expectedRevision: order.revision,
              unitIds: selected,
              comment: comment.trim(),
            });
        }}
      >
        <p>Выберите исходные единицы товара. Кэшбэк восстановится без денежной выплаты.</p>
        <fieldset disabled={pending} className="space-y-2">
          <legend className="sr-only">Товары для возврата кэшбэка</legend>
          {units.map((unit) => (
            <label key={unit.id} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={selected.includes(unit.id)}
                onChange={(event) =>
                  setSelected(event.target.checked ? [...selected, unit.id] : selected.filter((id) => id !== unit.id))
                }
              />
              <span>
                {order.lines.find((line) => line.variantId === unit.variantId)?.name ?? "Товар"} · единица{" "}
                {unit.unitIndex + 1} · {formatMinor(unit.spendMinor, order.currency)}
              </span>
            </label>
          ))}
        </fieldset>
        <TextArea
          label="Причина возврата"
          value={comment}
          maxLength={500}
          disabled={pending}
          onChange={(event) => setComment(event.target.value)}
        />
        <p>К возврату кэшбэком {formatMinor(total, order.currency)}</p>
        {error && <p role="alert">{error}</p>}
        <Button full type="submit" disabled={!selected.length || !comment.trim()} loading={pending}>
          Вернуть кэшбэк
        </Button>
      </form>
    </Sheet>
  );
}
