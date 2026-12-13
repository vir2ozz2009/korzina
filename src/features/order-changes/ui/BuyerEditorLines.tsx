import { Plus } from "lucide-react";
import type { BuyerOrder } from "../../../shared/contracts/buyer-order";
import type { BuyerCompositionQuote, OrderLine } from "../../../shared/contracts/order-changes";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ProductImage } from "../../../ui/ProductImage";
import { Stepper } from "../../../ui/Stepper";
import { previewDraftLine } from "../buyer-draft";
export function BuyerEditorLines({
  base,
  draft,
  quote,
  locked,
  minimum,
  update,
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
  return (
    <Card className="r5-card c34-products">
      {draft
        .filter((line) => line.quantity > 0)
        .map((line) => {
          const actual =
            quote.data?.lines.find((item) => item.after?.variantId === line.variantId)?.after ??
            previewDraftLine(base, line);
          return (
            <div key={line.variantId} className="c34-product-wrap">
              <div className="c34-product-row">
                <span className="photo-box size-20">
                  <ProductImage image={line.image} alt="" sizes="80px" className="size-full" />
                </span>
                <div className="c34-product-copy">
                  <strong className="text-label">{line.name}</strong>
                  <p className="text-meta text-muted-foreground">{line.unit}</p>
                  <div className="c34-product-bottom">
                    <Stepper
                      value={line.quantity}
                      max={999}
                      min={Math.max(0, minimum(line))}
                      removeLabel={`Удалить ${line.name}`}
                      disabled={locked}
                      onChange={(quantity) => update(line, quantity)}
                    />
                    <strong className="text-label">{formatMinor(actual.totalMinor, base.currency)}</strong>
                  </div>
                </div>
              </div>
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
