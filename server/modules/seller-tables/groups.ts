import type { TableIssue, TableRow } from "../../../src/shared/contracts/seller-tables";
import { uncategorizedId } from "../catalog/sale-pause";
import { normalize } from "./catalog";

type Group = { id: string; name: string; parent: string | null; position: number };
export function groupResolver(storage: DurableObjectStorage, errors: TableIssue[], names: Set<string>) {
  const positions = new Map<string, number>();
  const maps = { categories: new Map<string, Group[]>(), brands: new Map<string, Group[]>() };
  for (const kind of ["categories", "brands"] as const) {
    let after = "";
    for (;;) {
      const rows = storage.sql
        .exec<Group>(
          `SELECT id,name,position,${kind === "categories" ? "parent_id" : "NULL"} AS parent FROM ${kind} WHERE id>? ORDER BY id LIMIT 50`,
          after,
        )
        .toArray();
      for (const row of rows) {
        const scope = JSON.stringify([kind, row.parent]);
        if (row.id !== uncategorizedId) positions.set(scope, Math.max(positions.get(scope) ?? -1, row.position));
        const key = JSON.stringify([row.parent, normalize(row.name)]);
        maps[kind].set(key, [...(maps[kind].get(key) ?? []), row]);
      }
      if (rows.length < 50) break;
      after = rows.at(-1)?.id ?? "";
    }
  }
  const resolved = new Map<
    string,
    {
      kind: "categories" | "brands";
      id: string;
      name: string;
      parent: string | null;
      position: number;
      existing: boolean;
    }
  >();
  function get(kind: "categories" | "brands", name: string, parent: string | null, row: number): string | null {
    if (!name) return null;
    const key = JSON.stringify([kind, parent, normalize(name)]);
    const found = maps[kind].get(JSON.stringify([parent, normalize(name)])) ?? [];
    if (found.length > 1)
      errors.push({
        row,
        field: kind === "brands" ? "Бренд" : "Категория",
        message: "Название неоднозначно. Исправьте в редакторе",
      });
    if (!resolved.has(key)) {
      const scope = JSON.stringify([kind, parent]);
      const position = found[0]?.position ?? (positions.get(scope) ?? -1) + 1;
      if (!found.length) positions.set(scope, position);
      resolved.set(key, { kind, name, parent, position, existing: !!found.length, id: found[0]?.id ?? `new:${key}` });
      if (!found.length) names.add(name);
    }
    return resolved.get(key)?.id ?? null;
  }
  return {
    resolved,
    forRow(row: TableRow) {
      const { category, subcategory, brand } = row.values;
      const parent = get("categories", String(category ?? ""), null, row.row);
      const child = parent && subcategory ? get("categories", String(subcategory), parent, row.row) : parent;
      return { category: child, brand: get("brands", String(brand ?? ""), null, row.row) };
    },
  };
}
