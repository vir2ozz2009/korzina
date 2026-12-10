import { Plus } from "lucide-react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { BuyerCompositionQuote, OrderLine } from "../../../shared/contracts/order-changes";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ProductRow } from "../../../ui/ProductRow";
import { previewDraftLine } from "../buyer-draft";
export function BuyerEditorLines({
  base,
  draft,
  quote,
  locked,
  minimum,
  update,
  canReduce,
  lastHint,
  onCancel,
  onPicker,
}: {
  base: BuyerOrder;
  draft: OrderLine[];
  quote: { data?: BuyerCompositionQuote };
  locked: boolean;
  minimum: (line: OrderLine) => number;
  update: (line: OrderLine, quantity: number) => void;
  canReduce: (line: OrderLine, quantity: number) => boolean;
  lastHint?: string;
  onCancel: () => void;
  onPicker: () => void;
}) {
  const floor = quote.data?.floor ?? base.compositionAccess?.floor;
  return (
    <Card className="c153-editor-lines">
      <h2 className="text-title-3">Состав заказа</h2>
      {draft
        .filter((line) => line.quantity > 0)
        .map((line) => {
          const actual =
            quote.data?.lines.find((item) => item.after?.variantId === line.variantId)?.after ??
            previewDraftLine(base, line);
          return (
            <div key={line.variantId} className="space-y-2">
              <ProductRow
                name={line.name}
                unit={`${line.unit} · ${formatMinor(actual.priceMinor, base.currency)} / шт.`}
                image={line.image ?? undefined}
                quantity={line.quantity}
                max={999}
                minQuantity={
                  draft.filter((item) => item.quantity > 0).length === 1 && !floor?.amountMinor
                    ? 0
                    : Math.max(1, minimum(line))
                }
                amountMinor={actual.totalMinor}
                currency={base.currency}
                variant="change"
                disabled={locked}
                onChange={(quantity) => update(line, quantity)}
                onRemove={() => update(line, 0)}
                removeDisabled={locked || (!!floor?.amountMinor && !canReduce(line, 0))}
              />
              {!!line.promoSavingsMinor &&
                line.quantity > (base.lines.find((item) => item.variantId === line.variantId)?.quantity ?? 0) && (
                  <p className="text-caption text-muted-foreground">Скидка — только на первую штуку</p>
                )}
              {lastHint === line.variantId && (
                <div className="space-y-1">
                  <p className="text-meta text-muted-foreground">Чтобы убрать всё, отмените заказ</p>
                  {base.canCancel && (
                    <Button full variant="secondary" onClick={() => onCancel()}>
                      Отменить заказ
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      <Button full variant="secondary" disabled={locked} icon={<Plus size={20} />} onClick={() => onPicker()}>
        Добавить товары
      </Button>
    </Card>
  );
}
