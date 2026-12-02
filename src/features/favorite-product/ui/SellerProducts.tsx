import { useState } from "react";
import type { FavoriteProductItem, FavoriteProductTerms } from "../../../shared/contracts/favorite-product";
import { Button } from "../../../ui/Button";
import { SearchField } from "../../../ui/SearchField";
import { Sheet } from "../../../ui/Sheet";
import { useSellerProducts } from "../seller-api";
import { Feedback } from "./Feedback";

type Props = {
  store: string;
  account: string;
  close: () => void;
  title: string;
  selected: string[];
  onSelect: (id: string, p: FavoriteProductItem) => void;
  packs?: boolean;
  eligible?: FavoriteProductTerms["assortment"];
  single?: boolean;
  confirm?: () => void;
};
export function SellerProducts({
  store,
  account,
  close,
  title,
  selected,
  onSelect,
  packs,
  eligible,
  single,
  confirm,
}: Props) {
  const [q, setQ] = useState("");
  const query = useSellerProducts(store, account, q);
  const products = query.data?.pages
    .flatMap((p) => p.items)
    .filter((p) => eligible?.mode !== "selected" || eligible.productIds.includes(p.productId));
  return (
    <Sheet
      open
      form
      title={title}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <div className="grid gap-4">
        <div className="favorite-picker-search">
          <SearchField label="Поиск по ассортименту" value={q} onChange={setQ} />
        </div>
        <fieldset className="favorite-field-choices">
          {products?.map((p) =>
            (packs
              ? p.variants.map((v) => ({ id: v.id, name: `${p.name} · ${v.name}` }))
              : [{ id: p.productId, name: p.name }]
            ).map((v) => (
              <label key={v.id}>
                <input
                  type={single ? "radio" : "checkbox"}
                  name={title}
                  checked={selected.includes(v.id)}
                  onChange={() => onSelect(v.id, p)}
                />
                <span>
                  {v.name}
                  {!packs && <small className="favorite-muted block">Все видимые фасовки</small>}
                </span>
              </label>
            )),
          )}
        </fieldset>
        {query.error ? (
          <Feedback error={query.error} retry={() => void query.refetch()} />
        ) : query.isPending ? (
          <p aria-busy="true">Загружаем товары…</p>
        ) : (
          !products?.length && <p>Ничего не найдено</p>
        )}
        {query.hasNextPage && (
          <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Показать ещё
          </Button>
        )}
        <Button full onClick={confirm ?? close}>
          {single ? "Готово" : `Готово · ${selected.length}`}
        </Button>
      </div>
    </Sheet>
  );
}
