import { type Dispatch, type SetStateAction, useState } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";

type Scope = "all" | "products" | "variants" | "categories";
type Catalog = {
  variants: { id: string; name: string; productId: string; productName: string }[];
  categories: { id: string; name: string }[];
};
export function PersonalScope({
  scope,
  setScope,
  ids,
  setIds,
  catalog,
}: {
  scope: Scope;
  setScope: Dispatch<SetStateAction<Scope>>;
  ids: string[];
  setIds: Dispatch<SetStateAction<string[]>>;
  catalog?: Catalog;
}) {
  const [pending, setPending] = useState<Scope>();
  const choices =
    scope === "categories"
      ? catalog?.categories
      : scope === "products"
        ? [...new Map(catalog?.variants.map((v) => [v.productId, { id: v.productId, name: v.productName }])).values()]
        : catalog?.variants.map((v) => ({ id: v.id, name: [v.productName, v.name].filter(Boolean).join(" · ") }));
  return (
    <>
      <div className="space-y-2">
        <h2 className="text-title-3">Товары</h2>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "Все"],
              ["products", "Выбранные товары"],
              ["variants", "Фасовки"],
              ["categories", "Категории"],
            ] as const
          ).map(([key, label]) => (
            <Chip
              key={key}
              selected={scope === key}
              onClick={() => {
                if (key === scope) return;
                if (ids.length) setPending(key);
                else {
                  setScope(key);
                  setIds([]);
                }
              }}
            >
              {label}
            </Chip>
          ))}
        </div>
      </div>
      {pending && (
        <div>
          <p>Сбросить выбранные товары?</p>
          <Button variant="secondary" onClick={() => setPending(undefined)}>
            Отмена
          </Button>
          <Button
            onClick={() => {
              setScope(pending);
              setIds([]);
              setPending(undefined);
            }}
          >
            Сбросить
          </Button>
        </div>
      )}
      {scope !== "all" && (
        <fieldset className="space-y-2">
          <legend>Выберите до 50</legend>
          {choices?.map((item) => (
            <label className="flex min-h-11 items-center gap-2" key={item.id}>
              <input
                type="checkbox"
                checked={ids.includes(item.id)}
                onChange={(event) =>
                  setIds((previous) =>
                    event.target.checked ? [...previous, item.id] : previous.filter((id) => id !== item.id),
                  )
                }
              />
              {item.name}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

export function useOfferScope(initial?: { terms: PromoTerms }) {
  const [scope, setScope] = useState<Scope>(initial?.terms.scope.type ?? "all");
  const [ids, setIds] = useState<string[]>(() =>
    initial && initial.terms.scope.type !== "all" ? initial.terms.scope.ids : [],
  );
  return { scope, setScope, ids, setIds };
}
