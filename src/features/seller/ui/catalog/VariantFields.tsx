import { type ReactNode, useState } from "react";
import type { SellerProductInput, SellerVariant } from "../../../../shared/contracts/seller-catalog";
import { currencyUnit, minorInput, parseMinorInput } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Input } from "../../../../ui/Input";
import { Sheet } from "../../../../ui/Sheet";
import { Switch } from "../../../../ui/Switch";
import { type PricePromoContext, VariantPricePromo } from "./VariantPricePromo";

export type VariantDraft = {
  key: string;
  id?: string;
  name: string;
  guide: string;
  price: string;
  oldPrice: string;
  promoDates?: SellerProductInput["variants"][number]["promoDates"];
  promoStartsAt?: number | null;
  promoEndsAt?: number | null;
  stock: string;
  unlimited: boolean;
  visible: boolean;
  pause?: "tomorrow" | "manual" | "resume";
  salePause: number | null;
  baseline?: SellerProductInput["variants"][number]["stockBaseline"];
};
export function variantDraft(currency: string, row?: SellerVariant): VariantDraft {
  return {
    key: row?.id ?? crypto.randomUUID(),
    id: row?.id,
    name: row?.name ?? "",
    guide: row?.guideMinor == null ? "" : minorInput(row.guideMinor, currency),
    price: row ? minorInput(row.priceMinor, currency) : "",
    oldPrice: row?.oldPriceMinor == null ? "" : minorInput(row.oldPriceMinor, currency),
    promoStartsAt: row?.promoStartsAt,
    promoEndsAt: row?.promoEndsAt,
    stock: row?.stock == null ? "" : String(row.stock),
    unlimited: row?.stock === null,
    visible: row?.visible ?? true,
    salePause: row?.salePause ?? null,
    baseline: row ? { stock: row.stock, revision: row.stockRevision, purchased: row.purchased } : undefined,
  };
}

export function variantInput(row: VariantDraft, currency: string, made = false) {
  const priceMinor = parseMinorInput(row.price || (made ? "0" : ""), currency);
  const guideMinor = row.guide ? parseMinorInput(row.guide, currency) : null;
  if (made && (guideMinor === undefined || guideMinor === 0)) throw new Error("Укажите корректную цену от");
  const oldPriceMinor = row.oldPrice ? parseMinorInput(row.oldPrice, currency) : null;
  if (priceMinor === undefined || oldPriceMinor === undefined) throw new Error("Укажите корректную цену");
  if (!made && !row.unlimited && (!/^\d+$/u.test(row.stock) || !Number.isSafeInteger(Number(row.stock))))
    throw new Error("Укажите остаток целым числом от 0 или выберите «Без лимита»");
  return {
    id: row.id,
    name: row.name,
    priceMinor,
    guideMinor,
    oldPriceMinor,
    ...(row.promoDates !== undefined && { promoDates: row.promoDates }),
    visible: row.visible,
    stock: made ? (row.baseline?.stock ?? null) : row.unlimited ? null : Number(row.stock),
    stockBaseline: row.baseline,
    pause: row.pause,
  };
}

export function VariantFields({
  row,
  patch,
  multiple,
  disabled,
  sale,
  error,
  promotion,
  promoHeading,
  madeToOrder = false,
  currency,
}: {
  row: VariantDraft;
  patch: (draft: Partial<VariantDraft>) => void;
  multiple: boolean;
  disabled: boolean;
  sale?: boolean;
  error?: string;
  promotion?: PricePromoContext;
  promoHeading?: ReactNode;
  madeToOrder?: boolean;
  currency?: string;
}) {
  const [showPause, setShowPause] = useState(false);
  const inSale =
    row.visible &&
    (row.unlimited || Number(row.stock) > 0) &&
    (row.pause === "resume" || (!row.pause && row.salePause === null));
  const nameField = multiple && (
    <Input
      label="Название фасовки"
      value={row.name}
      maxLength={120}
      disabled={disabled}
      error={error}
      onChange={(event) => patch({ name: event.target.value })}
    />
  );
  const stockFields = (
    <>
      {promoHeading && nameField}
      <Input
        label="Остаток"
        value={row.stock}
        inputMode="numeric"
        disabled={disabled || row.unlimited}
        onChange={(event) => patch({ stock: event.target.value })}
      />
      <Switch
        label="Без лимита"
        checked={row.unlimited}
        disabled={disabled}
        onChange={(event) => patch({ unlimited: event.target.checked })}
      />
      {multiple && (
        <Switch
          label="Показывать фасовку"
          checked={row.visible}
          disabled={disabled}
          onChange={(event) => patch({ visible: event.target.checked })}
        />
      )}
      {sale && row.visible && (
        <Switch
          label="В продаже"
          checked={inSale}
          disabled={disabled}
          onChange={() => {
            if (inSale) setShowPause(true);
            else if (row.unlimited || Number(row.stock) > 0) patch({ pause: "resume" });
            else setShowPause(true);
          }}
        />
      )}
    </>
  );
  if (madeToOrder)
    return (
      <>
        {nameField}
        <Input
          label="Цена от"
          hint="Можно оставить пустой"
          unit={currency ? currencyUnit(currency) : undefined}
          value={row.guide}
          inputMode="decimal"
          disabled={disabled}
          onChange={(event) => patch({ guide: event.target.value })}
        />
      </>
    );
  return (
    <>
      {!promoHeading && nameField}
      {promotion ? (
        <VariantPricePromo {...promotion} row={row} patch={patch} disabled={disabled} heading={promoHeading} />
      ) : (
        <>
          <Input
            label="Цена без скидки"
            value={row.oldPrice}
            unit={currency ? currencyUnit(currency) : undefined}
            inputMode="decimal"
            disabled={disabled}
            onChange={(event) => patch({ oldPrice: event.target.value })}
          />
          <Input
            label={row.oldPrice ? "Цена со скидкой" : "Цена"}
            value={row.price}
            unit={currency ? currencyUnit(currency) : undefined}
            inputMode="decimal"
            disabled={disabled}
            onChange={(event) => patch({ price: event.target.value })}
          />
        </>
      )}
      {promoHeading ? <Card>{stockFields}</Card> : stockFields}
      {showPause && (
        <Sheet open title={inSale ? "Снять с продажи" : "Сколько есть?"} onOpenChange={setShowPause} form>
          <div className="space-y-2">
            {inSale ? (
              (["tomorrow", "manual"] as const).map((duration) => (
                <Button
                  key={duration}
                  full
                  variant="secondary"
                  onClick={() => {
                    patch({ pause: duration });
                    setShowPause(false);
                  }}
                >
                  {duration === "tomorrow" ? "До завтра" : "Пока не верну"}
                </Button>
              ))
            ) : (
              <>
                <Input
                  label="Количество"
                  value={row.stock}
                  inputMode="numeric"
                  onChange={(event) => patch({ stock: event.target.value })}
                />
                <Button variant="secondary" onClick={() => patch({ unlimited: true })}>
                  Без лимита
                </Button>
                <Button
                  full
                  disabled={!row.unlimited && !(Number(row.stock) > 0)}
                  onClick={() => {
                    patch({ pause: "resume" });
                    setShowPause(false);
                  }}
                >
                  Вернуть в продажу
                </Button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
