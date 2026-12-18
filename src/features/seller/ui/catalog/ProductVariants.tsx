import { Package, Plus } from "lucide-react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { PromoPhoto } from "../promo/PromoPresentation";
import { Row, Section } from "../SellerSections";
import type { useProductEditor } from "./useProductEditor";
import { VariantFields, variantDraft } from "./VariantFields";
import type { PricePromoContext } from "./VariantPricePromo";

type Editor = ReturnType<typeof useProductEditor>;

export function ProductVariantEditor({
  editor,
  canWrite,
  editing,
  promotion,
  currency,
}: {
  editor: Editor;
  canWrite: boolean;
  editing: NonNullable<Editor["editing"]>;
  currency: string;
  promotion?: PricePromoContext;
}) {
  const { variants, setVariants, setEditing, disabled, patchVariant, text, photos } = editor;
  const body = (
    <>
      {!promotion && <h2 className="text-title-3">{editing.value.id ? "Редактировать фасовку" : "Новая фасовка"}</h2>}
      {!text.madeToOrder &&
        editor.demand?.variants.find((row) => row.id === editing.value.id)?.waitingCount !== undefined && (
          <p className="text-label text-primary-text">
            Ждут {editor.demand?.variants.find((row) => row.id === editing.value.id)?.waitingCount}
          </p>
        )}
      <VariantFields
        currency={currency}
        madeToOrder={editor.text.madeToOrder}
        row={editing.value}
        promotion={promotion}
        promoHeading={
          promotion && (
            <div className="flex items-center gap-3">
              <PromoPhoto image={photos.items[0]?.src ?? null} className="w-14 shrink-0" />
              <div className="min-w-0 wrap-anywhere">
                <p className="text-title-3">{text.name || "Товар"}</p>
                {editing.value.name && <p className="text-body text-muted-foreground">{editing.value.name}</p>}
              </div>
            </div>
          )
        }
        multiple={variants.length > 1 || !editing.value.id}
        disabled={disabled}
        sale
        error={editing.nameError}
        patch={(patch) =>
          setEditing({
            ...editing,
            value: { ...editing.value, ...patch },
            nameError: patch.name === undefined ? editing.nameError : undefined,
          })
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setEditing(undefined)}>
          Назад
        </Button>
        <Button
          disabled={disabled}
          onClick={() => {
            if (promotion) return editor.confirmVariant();
            if (editing.index < variants.length) patchVariant(editing.index, editing.value);
            else setVariants([...variants, editing.value]);
            setEditing(undefined);
          }}
        >
          {promotion && editor.baseline ? "Сохранить" : "Готово"}
        </Button>
      </div>
      {canWrite && variants.length > 1 && editing.index < variants.length && (
        <Button
          variant="ghost"
          onClick={() => {
            setVariants(variants.filter((_, index) => index !== editing.index));
            setEditing(undefined);
          }}
        >
          Удалить фасовку
        </Button>
      )}
    </>
  );
  return promotion ? body : <Card>{body}</Card>;
}

export function ProductVariants({
  editor,
  canWrite,
  currency,
  promotion,
}: {
  editor: Editor;
  canWrite: boolean;
  currency: string;
  promotion?: PricePromoContext;
}) {
  const { variants, setEditing, disabled, patchVariant } = editor;
  return (
    <Section title="Фасовки">
      {variants.length === 1 ? (
        <>
          {!editor.text.madeToOrder && editor.demand?.variants[0]?.waitingCount !== undefined && (
            <p className="text-label text-primary-text">Ждут {editor.demand.variants[0].waitingCount}</p>
          )}
          <VariantFields
            currency={currency}
            madeToOrder={editor.text.madeToOrder}
            row={variants[0]}
            promotion={promotion}
            patch={(patch) => patchVariant(0, patch)}
            multiple={false}
            disabled={disabled}
          />
        </>
      ) : (
        <>
          {variants.map((row, index) => (
            <Row
              Icon={Package}
              key={row.key}
              title={row.name || "Название фасовки"}
              value={editor.text.madeToOrder ? row.guide : row.price}
              subtitle={
                !editor.text.madeToOrder && editor.demand?.variants.find((item) => item.id === row.id)?.waitingCount
                  ? `Ждут ${editor.demand?.variants.find((item) => item.id === row.id)?.waitingCount}`
                  : !row.visible
                    ? "Фасовка скрыта"
                    : row.unlimited
                      ? "Без лимита"
                      : row.stock
                        ? `${row.stock} шт.`
                        : undefined
              }
              onClick={() => setEditing({ index, value: row })}
            />
          ))}
        </>
      )}
      {canWrite && (
        <Row
          title="Добавить фасовку"
          Icon={Plus}
          disabled={disabled || variants.length >= 20}
          onClick={() => setEditing({ index: variants.length, value: variantDraft(currency) })}
        />
      )}
    </Section>
  );
}
