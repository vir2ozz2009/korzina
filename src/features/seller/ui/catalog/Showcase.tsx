import { Layers, Megaphone, Package, Palette } from "lucide-react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { EmptyState } from "../../../../ui/EmptyState";
import { ListItem } from "../../../../ui/ListItem";
import { useHomeSections } from "../../home-sections-api";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { useCatalogNav } from "./navigation";

export function Showcase({ store, frame, canWrite }: { store: string; frame: CatalogFrame; canWrite: boolean }) {
  const query = useHomeSections(store);
  const nav = useCatalogNav(store);
  if (!canWrite) return frame(<EmptyState title="Недостаточно прав" />);
  return frame(
    <QueryBoundary query={query} template="list">
      {({ sections }) => (
        <div className="showcase-cat -mx-3 -mt-3 space-y-3 p-3">
          <ListItem title="Цвет витрины" icon={<Palette />} onClick={() => nav.open("/seller/shop-color", { store })} />
          <ListItem
            title="Категории"
            subtitle={sections.categories ? "Разделы на главной" : "Скрыта с главной"}
            icon={<Package />}
            onClick={() => nav.open("/seller/showcase/categories", { store })}
          />
          <ListItem
            title="Подборки"
            subtitle={sections.collections ? "Товары по теме" : "Скрыта с главной"}
            icon={<Layers />}
            onClick={() => nav.open("/seller/collections", { store })}
          />
          <ListItem
            title="Баннеры"
            subtitle="Крупные карточки на главной"
            icon={<Megaphone />}
            onClick={() => nav.open("/seller/banners", { store })}
          />
        </div>
      )}
    </QueryBoundary>,
  );
}
