import {
  type TableChange,
  type TableIssue,
  type TableRow,
  type TableValue,
  tableColumns,
} from "../../../src/shared/contracts/seller-tables";
import { type BaseRow, baseRow, catalogRows, normalize } from "./catalog";
import { groupResolver } from "./groups";
import { commonFields, productKey } from "./validation";

export function buildPlan(storage: DurableObjectStorage, base: string, rows: TableRow[], initial: TableIssue[]) {
  const errors = [...initial],
    warnings: TableIssue[] = [],
    changes: TableChange[] = [],
    groups = new Set<string>();
  const resolver = groupResolver(storage, errors, groups);
  const ids = [...new Set(rows.map((r) => String(r.values.product ?? "")).filter(Boolean))];
  const originals = new Map<string, BaseRow>();
  const originalProducts = new Map<string, BaseRow>();
  for (let i = 0; i < ids.length; i += 50) {
    const json = JSON.stringify(ids.slice(i, i + 50));
    let after = "";
    for (;;) {
      const page = storage.sql
        .exec<{ id: string; data: string }>(
          `SELECT id,data FROM table_base_rows
       WHERE base=? AND product IN (SELECT value FROM json_each(?)) AND id>? ORDER BY id LIMIT 50`,
          base,
          json,
          after,
        )
        .toArray();
      for (const row of page) {
        const saved = JSON.parse(row.data) as BaseRow;
        originals.set(row.id, saved);
        originalProducts.set(String(saved.values.product), saved);
      }
      if (page.length < 50) break;
      after = page.at(-1)?.id ?? "";
    }
  }
  const current = new Map<string, ReturnType<typeof catalogRows>[number]>(),
    products = new Map<string, ReturnType<typeof catalogRows>>();
  for (let i = 0; i < ids.length; i += 50)
    for (const row of catalogRows(storage, ids.slice(i, i + 50))) {
      current.set(row.id, row);
      products.set(row.product, [...(products.get(row.product) ?? []), row]);
    }
  const grouped = new Map<string, TableRow[]>();
  const marked = new Set<string>();
  for (const row of rows) {
    const key = productKey(row);
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
    const { product, variant } = row.values;
    const fail = (message: string) => errors.push({ row: row.row, field: "Товар Korzina", message });
    if (product && (!originalProducts.has(String(product)) || !products.has(String(product))))
      fail("Товар удалён или изменены отметки Korzina");
    if (variant) {
      if (marked.has(String(variant))) fail("Отметка фасовки повторяется");
      marked.add(String(variant));
      if (
        originals.get(String(variant))?.values.product !== product ||
        current.get(String(variant))?.product !== product
      )
        fail("Фасовка удалена или изменены отметки Korzina");
    }
  }
  const similarNames = new Set<string>();
  const newNames = [...grouped.values()]
    .filter((g) => !g[0].values.product)
    .map((g) => String(g[0].values.name ?? ""))
    .filter(Boolean);
  for (let i = 0; i < newNames.length; i += 50) {
    const match = newNames
      .slice(i, i + 50)
      .map((name) => `"${name.replaceAll('"', '""')}"`)
      .join(" OR ");
    const found = storage.sql
      .exec<{ name: string }>("SELECT DISTINCT name FROM seller_product_search WHERE name MATCH ?", match)
      .toArray();
    for (const item of found) similarNames.add(normalize(item.name));
  }
  for (const [key, entries] of grouped) {
    const first = entries[0],
      existing = !!first.values.product;
    const prior = products.get(String(first.values.product)) ?? [];
    for (const field of commonFields) {
      const nonempty = entries.filter((r) => r.values[field] !== undefined);
      if (new Set(nonempty.map((r) => String(r.values[field]))).size > 1)
        for (const row of nonempty)
          errors.push({ row: row.row, field: tableColumns[field], message: "Общее поле товара должно совпадать" });
    }
    const count = prior.length + entries.filter((r) => !r.values.variant).length;
    if (count > 20) errors.push({ row: first.row, field: "Фасовка", message: "Не больше 20 фасовок на товар" });
    const names = new Map(prior.map((v) => [v.id, normalize(v.unit)]));
    for (const row of entries)
      names.set(
        String(row.values.variant || `new:${row.row}`),
        normalize(row.values.unit ?? current.get(String(row.values.variant))?.unit),
      );
    const all = [...names.values()];
    for (const row of entries) {
      const name = names.get(String(row.values.variant || `new:${row.row}`)) ?? "";
      if ((count > 1 && !name) || all.filter((v) => v === name).length > 1)
        errors.push({ row: row.row, field: "Фасовка", message: !name ? "Укажите название" : "Название повторяется" });
    }
    for (const row of entries) {
      const saved = originals.get(String(row.values.variant)) ?? originalProducts.get(String(row.values.product));
      const now = current.get(String(row.values.variant)) ?? prior[0];
      for (const field of Object.keys(tableColumns) as (keyof typeof tableColumns)[]) {
        if (field === "product" || field === "variant") continue;
        if (commonFields.includes(field) && entries.find((r) => r.values[field] !== undefined)?.row !== row.row)
          continue;
        const value = row.values[field];
        if (value === undefined) continue;
        const before = saved?.values[field] ?? null;
        const currentValue = now ? baseRow(now).values[field] : null;
        const isNew = !existing || (!row.values.variant && !commonFields.includes(field));
        if (!isNew && value === before) continue;
        const stockChanged = field === "stock" && !isNew && saved?.stockRevision !== now?.stockRevision;
        if (!isNew && value === currentValue) continue;
        changes.push({
          newProduct: !existing,
          row: row.row,
          product: key,
          variant: String(row.values.variant || `new:${row.row}`),
          name: String(first.values.name ?? now?.name ?? ""),
          unit: String(row.values.unit ?? now?.unit ?? ""),
          field,
          before,
          current: currentValue,
          value,
          conflict: !isNew && (stockChanged || before !== currentValue),
          ...(field === "stock" && { stockRevision: now?.stockRevision }),
        });
      }
      const price = row.values.price ?? now?.price ?? 0,
        old = row.values.oldPrice === undefined ? now?.oldPrice : row.values.oldPrice;
      if (old !== null && old !== undefined && Number(old) <= Number(price))
        errors.push({ row: row.row, field: "Старая цена", message: "Старая цена должна быть выше новой" });
      if (
        ((now?.promoStarts !== null && now?.promoStarts !== undefined) ||
          (now?.promoEnds !== null && now?.promoEnds !== undefined)) &&
        !old
      )
        errors.push({ row: row.row, field: "Старая цена", message: "Исправьте действующую акцию в редакторе товара" });
    }
    if (!existing || changes.some((c) => c.product === key && ["category", "subcategory", "brand"].includes(c.field))) {
      const currentValues = prior[0] ? baseRow(prior[0]).values : {};
      resolver.forRow({
        row: first.row,
        values: {
          ...currentValues,
          ...Object.fromEntries(
            entries.flatMap((r) =>
              Object.entries(r.values).filter(([f]) => commonFields.includes(f as keyof typeof tableColumns)),
            ),
          ),
        },
      });
    }
    if (!existing) {
      if (similarNames.has(normalize(first.values.name)))
        warnings.push({ row: first.row, field: "Название", message: "Возможно, этот товар уже есть" });
    }
  }
  const added = [...grouped].filter(([, list]) => !list[0].values.product).length;
  const changed = new Set(changes.filter((c) => !c.newProduct).map((c) => c.product)).size;
  return {
    empty: !rows.length,
    added,
    changed,
    changes,
    errors,
    warnings,
    groups: [...groups],
    grouped,
    resolver,
    current,
    products,
  };
}
export function planExpectation(plan: ReturnType<typeof buildPlan>, row: number) {
  return JSON.stringify({
    changes: plan.changes.filter((c) => c.row === row),
    errors: plan.errors.filter((c) => c.row === row),
  });
}
export function selectedValue(change: TableChange, choice: "current" | "file"): TableValue {
  return change.conflict && choice === "current" ? change.current : change.value;
}
