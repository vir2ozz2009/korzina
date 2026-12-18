import type { TableChange, TableField, TableRow, TableValue } from "../../../src/shared/contracts/seller-tables";
import { ApiError } from "../../../src/shared/errors";
import { uncategorizedId } from "../catalog/sale-pause";
import { baseRow } from "./catalog";
import { type buildPlan, selectedValue } from "./plan";
import { commonFields } from "./validation";

const productFields = { name: "name", description: "description" } as const;
const variantFields = { unit: "name", price: "price_minor", oldPrice: "old_price_minor", stock: "stock" } as const;
export function writePlan(
  storage: DurableObjectStorage,
  plan: ReturnType<typeof buildPlan>,
  choice: "current" | "file",
) {
  const groupIds = new Map<string, string>();
  function groupId(id: string | null): string | null {
    if (!id) return null;
    if (!id.startsWith("new:")) return id;
    if (groupIds.has(id)) return groupIds.get(id) ?? null;
    const group = [...plan.resolver.resolved.values()].find((g) => g.id === id);
    if (!group) throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте ещё раз");
    const next = crypto.randomUUID(),
      parent = groupId(group.parent);
    if (group.kind === "categories")
      storage.sql.exec(
        "INSERT INTO categories(id,name,parent_id,visible,position) VALUES(?,?,?,1,coalesce((SELECT max(position)+1 FROM categories WHERE parent_id IS ?),0))",
        next,
        group.name,
        parent,
        parent,
      );
    else
      storage.sql.exec(
        "INSERT INTO brands(id,name,visible,position) VALUES(?,?,1,coalesce((SELECT max(position)+1 FROM brands),0))",
        next,
        group.name,
      );
    groupIds.set(id, next);
    return next;
  }
  const applied: TableChange[] = [],
    changed = new Set<string>();
  let added = 0;
  const resolvedGroup = (values: TableRow["values"], row: number) => plan.resolver.forRow({ values, row });
  for (const [key, entries] of plan.grouped) {
    const first = entries[0],
      isNew = !first.values.product;
    const selected = plan.changes.filter((c) => c.product === key && (!c.conflict || choice === "file"));
    if (!isNew && !selected.length && entries.every((r) => r.values.variant)) continue;
    const product = isNew ? crypto.randomUUID() : String(first.values.product);
    const current = plan.products.get(product)?.[0];
    const values: Partial<Record<TableField, TableValue>> = current
      ? { ...baseRow(current).values }
      : { name: "", description: "" };
    for (const change of selected)
      if (commonFields.includes(change.field)) values[change.field] = selectedValue(change, choice);
    if (isNew) {
      const group = resolvedGroup(values, first.row);
      storage.sql.exec("INSERT OR IGNORE INTO categories(id,name,visible) VALUES (?,'',0)", uncategorizedId);
      storage.sql.exec(
        "INSERT INTO products(id,name,description,category_id,brand_id,published,visible,revision) VALUES(?,?,?,?,?,1,1,1)",
        product,
        String(values.name),
        String(values.description ?? ""),
        groupId(group.category) ?? uncategorizedId,
        groupId(group.brand),
      );
      added++;
    } else {
      for (const change of selected) {
        if (change.field in productFields)
          storage.sql.exec(
            `UPDATE products SET ${productFields[change.field as keyof typeof productFields]}=? WHERE id=?`,
            change.value,
            product,
          );
      }
      if (selected.some((c) => ["category", "subcategory", "brand"].includes(c.field))) {
        const group = resolvedGroup(values, first.row);
        if (selected.some((c) => c.field === "category" || c.field === "subcategory"))
          storage.sql.exec(
            "UPDATE products SET category_id=? WHERE id=?",
            groupId(group.category) ?? uncategorizedId,
            product,
          );
        if (selected.some((c) => c.field === "brand"))
          storage.sql.exec("UPDATE products SET brand_id=? WHERE id=?", groupId(group.brand), product);
      }
      changed.add(product);
    }
    const reveal =
      current &&
      !current.productVisible &&
      (selected.some((c) => c.field === "visible" && c.value === "да") ||
        entries.some((r) => !r.values.variant && r.values.visible !== "нет"));
    if (reveal) {
      storage.sql.exec("UPDATE variants SET visible=0 WHERE product_id=? AND visible<>0", product);
      storage.sql.exec("UPDATE products SET visible=1,published=1 WHERE id=?", product);
    }
    for (const row of entries) {
      const id = row.values.variant ? String(row.values.variant) : crypto.randomUUID();
      const edits = selected.filter((c) => c.row === row.row && !commonFields.includes(c.field));
      if (!row.values.variant) {
        const v = row.values;
        storage.sql.exec(
          `INSERT INTO variants(id,product_id,name,position,price_minor,old_price_minor,stock,visible)
         VALUES(?,?,?,coalesce((SELECT max(position)+1 FROM variants WHERE product_id=?),0),?,?,?,?)`,
          id,
          product,
          String(v.unit ?? ""),
          product,
          Number(v.price ?? 0),
          v.oldPrice ?? null,
          v.stock ?? null,
          Number(v.visible !== "нет"),
        );
      } else {
        for (const edit of edits)
          if (edit.field in variantFields)
            storage.sql.exec(
              `UPDATE variants SET ${variantFields[edit.field as keyof typeof variantFields]}=? WHERE id=?`,
              edit.value,
              id,
            );
      }
      const show = edits.find((c) => c.field === "visible");
      if (show) {
        storage.sql.exec("UPDATE variants SET visible=? WHERE id=?", Number(show.value === "да"), id);
      }
    }
    // Validate the selected merge too: keeping current conflicts may make a price/name combination invalid.
    const invalid = storage.sql
      .exec(
        `SELECT 1 FROM variants WHERE product_id=? AND
      ((old_price_minor IS NOT NULL AND old_price_minor<=price_minor) OR
      ((promo_starts_at IS NOT NULL OR promo_ends_at IS NOT NULL) AND old_price_minor IS NULL)) LIMIT 1`,
        product,
      )
      .toArray();
    const names = storage.sql
      .exec<{ name: string }>("SELECT name FROM variants WHERE product_id=? ORDER BY id", product)
      .toArray();
    const normalized = names.map((n) => n.name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("ru"));
    if (
      invalid.length ||
      new Set(normalized).size !== normalized.length ||
      (names.length > 1 && normalized.includes(""))
    )
      throw new ApiError("VALIDATION", "Проверьте цены и названия фасовок с выбранными текущими значениями");
    if (!isNew) storage.sql.exec("UPDATE products SET revision=revision+1 WHERE id=?", product);
    applied.push(...selected);
  }
  if (added || changed.size) storage.sql.exec("UPDATE catalog_state SET version=version+1 WHERE id=1");
  const revision = storage.sql.exec<{ version: number }>("SELECT version FROM catalog_state WHERE id=1").one().version;
  return { result: { added, changed: changed.size, revision }, applied };
}
