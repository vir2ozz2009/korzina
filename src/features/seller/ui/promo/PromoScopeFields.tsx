import { useState } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { Button } from "../../../../ui/Button";
import { Checkbox } from "../../../../ui/Checkbox";
import { ChipGroup } from "../../../../ui/ChipGroup";
import { Input } from "../../../../ui/Input";
import { ProductImage } from "../../../../ui/ProductImage";
import { useCatalogProducts } from "../../catalog-api";
import { PromoBundleFields } from "./PromoBundleFields";
import type { PromoFieldProps } from "./promo-field-props";
export function PromoScopeFields({ sheet, draft, setDraft, currency, catalog }: PromoFieldProps) {
  const scope = draft.scope;
  const patch = (v: Partial<PromoTerms>) => setDraft((p) => ({ ...p, ...v }));
  const [search, setSearch] = useState("");
  const products = useCatalogProducts(
    new URLSearchParams(location.search).get("store") ?? "",
    { q: search, filter: "all" },
    sheet === "На какие товары",
  );
  const productRows = products.data?.pages.flatMap((p) => p.items) ?? [];
  const choices =
    scope.type === "categories"
      ? catalog?.categories
      : scope.type === "products"
        ? [...new Map(catalog?.variants.map((v) => [v.productId, { id: v.productId, name: v.productName }])).values()]
        : catalog?.variants.map((v) => ({ id: v.id, name: [v.productName, v.name].filter(Boolean).join(" · ") }));
  return (
    <>
      {sheet === "На какие товары" &&
        (draft.group?.type === "bundle" ? (
          <PromoBundleFields terms={draft} group={draft.group} patch={patch} currency={currency} catalog={catalog} />
        ) : (
          <>
            <ChipGroup
              label="На какие товары"
              value={scope.type}
              options={[
                { value: "all", label: "Все" },
                { value: "categories", label: "Категории" },
                { value: "products", label: "Товары" },
                { value: "variants", label: "Фасовки" },
              ]}
              onChange={(v) =>
                patch({
                  scope: v === "all" ? { type: "all" } : { type: v as "products" | "categories" | "variants", ids: [] },
                })
              }
            />
            <Input type="search" label="Поиск товара" value={search} onChange={(e) => setSearch(e.target.value)} />
            {scope.type !== "all" &&
              choices
                ?.filter((c) => !search || c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
                .map((c) => {
                  const pid =
                    scope.type === "products" ? c.id : catalog?.variants.find((v) => v.id === c.id)?.productId;
                  const p = productRows.find((p) => p.id === pid);
                  return (
                    <div key={c.id} className="r6-product-row">
                      <ProductImage image={p?.image ?? null} alt="" className="size-12 shrink-0 rounded-md" />
                      <Checkbox
                        label={c.name}
                        checked={scope.ids.includes(c.id)}
                        onChange={(e) =>
                          patch({
                            scope: {
                              ...scope,
                              ids: e.target.checked ? [...scope.ids, c.id] : scope.ids.filter((n) => n !== c.id),
                            },
                          })
                        }
                      />
                    </div>
                  );
                })}
            {products.hasNextPage && (
              <Button variant="secondary" onClick={() => void products.fetchNextPage()}>
                Показать ещё товары
              </Button>
            )}
          </>
        ))}
    </>
  );
}
