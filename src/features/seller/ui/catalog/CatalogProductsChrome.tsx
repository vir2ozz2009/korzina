import { ArrowDownUp, Plus, X } from "lucide-react";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";
import { IconButton } from "../../../../ui/IconButton";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import { RatingStar } from "../../../../ui/RatingStar";
import { SearchField } from "../../../../ui/SearchField";
import type { CatalogHeader } from "./CatalogEditorFrame";

export function productListHeader({
  selecting,
  count,
  clearSelection,
  title,
  canWrite,
  select,
  order,
}: {
  selecting: boolean;
  count: number;
  clearSelection: () => void;
  title: string;
  canWrite: boolean;
  select: () => void;
  order: () => void;
}): CatalogHeader {
  return selecting
    ? {
        title: count ? `Выбрано ${count}` : "Выберите товары",
        hideSections: true,
        hideShop: true,
        content: (
          <div className="selection-bar">
            <IconButton aria-label="Снять выбор" onClick={clearSelection}>
              <X size={22} />
            </IconButton>
            <h1 className="text-title-2">{count ? `Выбрано ${count}` : "Выберите товары"}</h1>
          </div>
        ),
      }
    : {
        title,
        actions: canWrite ? (
          <div className="header-actions">
            <IconButton aria-label="Порядок товаров" className="bg-secondary" onClick={order}>
              <ArrowDownUp size={20} />
            </IconButton>
            <Button variant="secondary" onClick={select}>
              Выбрать
            </Button>
          </div>
        ) : undefined,
      };
}
export function CatalogProductsFooter({
  selecting,
  count,
  clearSelection,
  actions,
  add,
}: {
  selecting: boolean;
  count: number;
  clearSelection: () => void;
  actions: () => void;
  add: () => void;
}) {
  return selecting ? (
    <div className="selection-footer">
      <Button disabled={!count} onClick={actions}>
        Действия
      </Button>
      <Button variant="secondary" onClick={clearSelection}>
        Снять выбор
      </Button>
    </div>
  ) : (
    <Button full icon={<Plus size={18} />} onClick={add}>
      Добавить товар
    </Button>
  );
}

export const filters = [
  { value: "all", label: "Все" },
  { value: "low_stock", label: "Заканчиваются" },
  { value: "out_of_stock", label: "Нет в наличии" },
  { value: "hidden", label: "Скрытые" },
  { value: "uncategorized", label: "Без категории" },
] as const;
export function CatalogProductsToolbar({
  search,
  filter,
  change,
  reviews,
}: {
  search: string;
  filter: string;
  change: (q: string, filter: string) => void;
  reviews?: () => void;
}) {
  return (
    <div className="catalog-toolbar">
      <div className="[&_[data-field-surface]]:bg-card">
        <SearchField label="Поиск" value={search} onChange={(q) => change(q, filter)} />
      </div>
      <fieldset aria-label="Фильтры товаров" className="catalog-filters">
        {filters.map((choice) => (
          <Chip key={choice.value} selected={filter === choice.value} onClick={() => change(search, choice.value)}>
            {choice.label}
          </Chip>
        ))}
      </fieldset>
      {reviews && (
        <ListItem
          size="lg"
          title="Отзывы"
          icon={
            <IconSquare>
              <RatingStar filled size={16} />
            </IconSquare>
          }
          onClick={reviews}
        />
      )}
    </div>
  );
}

export const catalogStatus = { selling: "В продаже", unavailable: "Нет в наличии", hidden: "Скрыт" };
