import type { Dispatch, SetStateAction } from "react";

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
  const choices =
    scope === "categories"
      ? catalog?.categories
      : scope === "products"
        ? [...new Map(catalog?.variants.map((v) => [v.productId, { id: v.productId, name: v.productName }])).values()]
        : catalog?.variants.map((v) => ({ id: v.id, name: [v.productName, v.name].filter(Boolean).join(" · ") }));
  return (
    <>
      <label className="block">
        Товары{" "}
        <select
          className="w-full min-h-11"
          value={scope}
          onChange={(event) => {
            setScope(event.target.value as Scope);
            setIds([]);
          }}
        >
          <option value="all">Все товары без скидки</option>
          <option value="products">Товары</option>
          <option value="variants">Фасовки</option>
          <option value="categories">Категории</option>
        </select>
      </label>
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
