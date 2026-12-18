import { Boxes, Tags } from "lucide-react";
import type { SellerGroup, SellerProduct, SellerProductInput } from "../../../../shared/contracts/seller-catalog";
import { useFeature } from "../../../../shared/useFeature";
import { Input } from "../../../../ui/Input";
import { Select } from "../../../../ui/Select";
import { Switch } from "../../../../ui/Switch";
import { TextArea } from "../../../../ui/TextArea";
import { Row, Section } from "../SellerSections";
import { catalogStatus } from "./CatalogProductsChrome";

export function initialProductText(product?: SellerProduct, category?: string, brand?: string) {
  return {
    madeToOrder: product?.madeToOrder ?? false,
    name: product?.name ?? "",
    description: product?.description ?? "",
    ingredients: product?.ingredients ?? "",
    storageNotes: product?.storageNotes ?? "",
    categoryId: product ? product.categoryId : (category ?? null),
    brandId: product ? product.brandId : (brand ?? null),
    status: product?.status ?? ("selling" as const),
    recommendations: product?.recommendations ?? ("auto" as const),
    recommendationIds: product?.recommendationIds ?? [],
  };
}

export function ProductTextFields({
  draft,
  update,
  category,
  brand,
  onCategory,
  onBrand,
  disabled,
  error,
  waitingCount,
}: {
  draft: ReturnType<typeof initialProductText>;
  update: (patch: Partial<ReturnType<typeof initialProductText>>) => void;
  category?: SellerGroup;
  brand?: SellerGroup;
  onCategory: () => void;
  onBrand: () => void;
  disabled: boolean;
  error?: string;
  waitingCount?: number;
}) {
  const madeEnabled = useFeature("madeToOrder");
  return (
    <Section title="Основное">
      <Input
        label="Название"
        value={draft.name}
        maxLength={150}
        disabled={disabled}
        error={error}
        onChange={(event) => update({ name: event.target.value })}
      />
      {(
        [
          ["description", "Описание", 2500],
          ["ingredients", "Состав", 1200],
          ["storageNotes", "Хранение", 1200],
        ] as const
      ).map(([field, label, length]) => (
        <TextArea
          key={field}
          label={label}
          value={draft[field]}
          maxLength={length}
          disabled={disabled}
          onChange={(event) => update({ [field]: event.target.value })}
        />
      ))}
      {madeEnabled && (
        <div>
          <Switch
            label="На заказ"
            checked={draft.madeToOrder}
            disabled={disabled}
            onChange={(event) => update({ madeToOrder: event.target.checked })}
          />
          <p className="text-small text-muted-foreground">Покупатель опишет пожелания, цену предложите в чате</p>
          {waitingCount !== undefined && <p className="text-label text-primary-text">Ждут {waitingCount}</p>}
        </div>
      )}
      {!madeEnabled && waitingCount !== undefined && (
        <p className="text-label text-primary-text">Ждут {waitingCount}</p>
      )}
      <Row
        title="Категория"
        Icon={Boxes}
        value={category?.name ?? "Без категории"}
        disabled={disabled}
        onClick={onCategory}
      />
      <Row title="Бренд" Icon={Tags} value={brand?.name ?? "Без бренда"} disabled={disabled} onClick={onBrand} />
    </Section>
  );
}

export function ProductStatusFields({
  draft,
  disabled,
  changeStatus,
  onRecommendations,
  update,
}: {
  draft: ReturnType<typeof initialProductText>;
  disabled: boolean;
  changeStatus: (status: SellerProductInput["status"]) => void;
  onRecommendations: () => void;
  update: (patch: Partial<ReturnType<typeof initialProductText>>) => void;
}) {
  return (
    <>
      <Section title="Продажа">
        <div className="smm-sale">
          <Select
            label="Статус товара"
            value={draft.status}
            options={Object.entries(catalogStatus).map(([value, label]) => ({ value, label }))}
            disabled={disabled}
            onChange={(value) => changeStatus(value as SellerProductInput["status"])}
          />
        </div>
      </Section>
      <Section title="Рекомендации">
        <Select
          label="Рекомендации"
          value={draft.recommendations}
          disabled={disabled}
          options={[
            { value: "auto", label: "Автоматически" },
            { value: "manual", label: "Выбрать вручную" },
            { value: "off", label: "Выключены" },
          ]}
          onChange={(value) => update({ recommendations: value as typeof draft.recommendations })}
        />
        {draft.recommendations === "manual" && (
          <Row
            title="Подобрать товары"
            value={`${draft.recommendationIds.length} из 10`}
            disabled={disabled}
            onClick={onRecommendations}
          />
        )}
      </Section>
    </>
  );
}
