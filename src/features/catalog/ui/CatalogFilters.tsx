import { ArrowDownUp, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { CatalogFilters as Filters } from "../../../shared/contracts/catalog-list";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Checkbox } from "../../../ui/Checkbox";
import { Chip } from "../../../ui/Chip";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";
import { Radio } from "../../../ui/Radio";
import { Sheet } from "../../../ui/Sheet";
import { countLabel, sortOptions } from "./filter-labels";

type Choice = { id: string; name: string };
export function CatalogFilters({
  filters,
  hideCategory = false,
  onlyFilters = false,
  defaultSortLabel = "По умолчанию",
  categories,
  brands,
  currency,
  count,
  previewCount,
  pending,
  onDraft,
  onApply,
}: {
  filters: Filters;
  hideCategory?: boolean;
  onlyFilters?: boolean;
  defaultSortLabel?: string;
  categories: Choice[];
  brands: Choice[];
  currency: string;
  count: number | null;
  previewCount: number | null;
  pending: boolean;
  onDraft: (filters: Filters | undefined) => void;
  onApply: (filters: Filters) => void;
}) {
  const [sheet, setSheet] = useState<"filters" | "sort">();
  const [level, setLevel] = useState<"category" | "brand">();
  const [draft, setDraft] = useState(filters);
  const selected = (value?: string) => value?.split(",").filter(Boolean) ?? [];
  const update = (value: Filters) => {
    setDraft(value);
    onDraft(value);
  };
  const close = () => {
    setSheet(undefined);
    setLevel(undefined);
    onDraft(undefined);
  };
  const open = () => {
    setSheet("filters");
    setLevel(undefined);
    update(filters);
  };
  const digits =
    new Intl.NumberFormat("ru", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const scale = 10 ** digits;
  const amount = (value: string) => (value ? Math.round(Number(value) * scale) : undefined);
  const nonnegative = [draft.min, draft.max].every((v) => v === undefined || (Number.isFinite(v) && v >= 0));
  const rangeValid = nonnegative && (draft.min === undefined || draft.max === undefined || draft.min <= draft.max);
  const category = categories.find((c) => c.id === filters.cat);
  const activeBrands = brands.filter((b) => selected(filters.brands).includes(b.id));
  const hasPrice = filters.min !== undefined || filters.max !== undefined;
  const hasFilters = hasPrice || !!category || activeBrands.length > 0 || Boolean(filters.inStock);
  const sort = sortOptions.find(([value]) => value === filters.sort)?.[1] ?? defaultSortLabel;
  return (
    <>
      <div className="space-y-2">
        <fieldset className={`r2-toolbar ${onlyFilters ? "r2-toolbar-filters" : ""}`} aria-label="Управление списком">
          {!onlyFilters && count !== null && <span>{countLabel(count)}</span>}
          <div>
            {!onlyFilters && (
              <button type="button" aria-label={`Сортировка: ${sort}`} onClick={() => setSheet("sort")}>
                <ArrowDownUp size={18} />
                <span>{!filters.sort || filters.sort === "default" ? "Сортировка" : sort}</span>
              </button>
            )}
            <IconButton background="card" aria-label="Фильтры" onClick={open}>
              <SlidersHorizontal size={20} />
              {hasFilters && <i className="r2-filter-dot" />}
            </IconButton>
          </div>
        </fieldset>
        {hasFilters && (
          <div className="flex items-center gap-2 overflow-x-auto py-2">
            {hasPrice && (
              <Chip onClick={() => onApply({ ...filters, min: undefined, max: undefined })}>
                {filters.min === undefined ? "" : `От ${formatMinor(filters.min, currency)} `}
                {filters.max === undefined ? "" : `До ${formatMinor(filters.max, currency)} `}×
              </Chip>
            )}
            {category && <Chip onClick={() => onApply({ ...filters, cat: undefined })}>{category.name} ×</Chip>}
            {activeBrands.map((b) => (
              <Chip
                key={b.id}
                onClick={() =>
                  onApply({
                    ...filters,
                    brands:
                      selected(filters.brands)
                        .filter((id) => id !== b.id)
                        .join(",") || undefined,
                  })
                }
              >
                {b.name} ×
              </Chip>
            ))}
            {filters.inStock && <Chip onClick={() => onApply({ ...filters, inStock: undefined })}>В наличии ×</Chip>}
            <Button variant="ghost" onClick={() => onApply({ sort: filters.sort })}>
              Сбросить
            </Button>
          </div>
        )}
      </div>
      <Sheet
        open={Boolean(sheet)}
        title={
          sheet === "sort" ? "Сортировка" : level === "category" ? "Категория" : level === "brand" ? "Бренд" : "Фильтры"
        }
        onOpenChange={(visible) => {
          if (!visible) close();
        }}
      >
        {sheet === "sort" ? (
          <fieldset className="space-y-2" aria-label="Сортировка">
            {sortOptions.map(([value, label]) => (
              <Radio
                key={value}
                label={value === "default" ? defaultSortLabel : label}
                name="sort"
                checked={(filters.sort ?? "default") === value}
                onChange={() => {
                  onApply({ ...filters, sort: value === "default" ? undefined : value });
                  close();
                }}
              />
            ))}
          </fieldset>
        ) : level === "category" ? (
          <fieldset className="space-y-2" aria-label="Категория">
            {[{ id: "", name: "Все категории" }, ...categories].map((c) => (
              <Radio
                key={c.id}
                label={c.name}
                name="category"
                checked={(draft.cat ?? "") === c.id}
                onChange={() => {
                  update({ ...draft, cat: c.id || undefined });
                  setLevel(undefined);
                }}
              />
            ))}
            <Button full variant="secondary" onClick={() => setLevel(undefined)}>
              Назад
            </Button>
          </fieldset>
        ) : level === "brand" ? (
          <fieldset className="space-y-2" aria-label="Бренды">
            {brands.map((b) => (
              <Checkbox
                key={b.id}
                label={b.name}
                checked={selected(draft.brands).includes(b.id)}
                onChange={({ target }) => {
                  const values = selected(draft.brands).filter((id) => id !== b.id);
                  if (target.checked) values.push(b.id);
                  update({ ...draft, brands: values.sort().join(",") || undefined });
                }}
              />
            ))}
            <Button full onClick={() => setLevel(undefined)}>
              Готово
            </Button>
          </fieldset>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input
                label={`Цена от, ${formatMinor(0, currency).replace(/[0\s,.]/g, "")}`}
                placeholder={formatMinor(currency === "VND" ? 100000 : 10000, currency)}
                error={nonnegative ? undefined : "Введите корректную цену"}
                type="number"
                min="0"
                step={1 / scale}
                value={draft.min === undefined ? "" : draft.min / scale}
                onChange={(e) => update({ ...draft, min: amount(e.target.value) })}
              />
              <Input
                label={`Цена до, ${formatMinor(0, currency).replace(/[0\s,.]/g, "")}`}
                placeholder={formatMinor(currency === "VND" ? 100000 : 10000, currency)}
                type="number"
                min="0"
                step={1 / scale}
                value={draft.max === undefined ? "" : draft.max / scale}
                onChange={(e) => update({ ...draft, max: amount(e.target.value) })}
                error={
                  rangeValid
                    ? undefined
                    : nonnegative
                      ? "Цена «До» должна быть не меньше «От»"
                      : "Введите корректную цену"
                }
              />
            </div>
            {!hideCategory && (
              <>
                <p className="text-label">Категория</p>
                <Button full variant="secondary" onClick={() => setLevel("category")}>
                  {categories.find((c) => c.id === draft.cat)?.name ?? "Все категории"} ›
                </Button>
              </>
            )}
            <p className="text-label">Бренд</p>
            <Button full variant="secondary" onClick={() => setLevel("brand")}>
              {selected(draft.brands).length ? `Выбрано: ${selected(draft.brands).length}` : "Все бренды"} ›
            </Button>
            <Checkbox
              label="Только в наличии"
              checked={!!draft.inStock}
              onChange={({ target }) => update({ ...draft, inStock: target.checked ? "1" : undefined })}
            />
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => update({ sort: draft.sort })}>
                Сбросить
              </Button>
              <Button
                className="grow"
                disabled={!rangeValid}
                loading={pending}
                onClick={() => {
                  onApply(draft);
                  close();
                }}
              >
                {previewCount === null ? "Показать товары" : `Показать ${countLabel(previewCount)}`}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
