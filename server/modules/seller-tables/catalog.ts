import type { TableField, TableValue } from "../../../src/shared/contracts/seller-tables";
import { minorInput } from "../../../src/shared/money";
import { uncategorizedId } from "../catalog/sale-pause";

export type CatalogRow = {
  id: string;
  product: string;
  name: string;
  description: string;
  unit: string;
  price: number;
  oldPrice: number | null;
  stock: number | null;
  stockRevision: number;
  visible: number;
  productVisible: number;
  category: string;
  subcategory: string;
  brand: string;
  promoStarts: number | null;
  promoEnds: number | null;
};
export type BaseRow = { values: Record<TableField, TableValue>; stockRevision: number };
const fields = `v.id,p.id AS product,p.name,p.description,v.name AS unit,v.price_minor AS price,
 v.old_price_minor AS oldPrice,v.stock,v.stock_revision AS stockRevision,v.visible,(p.visible AND p.published) AS productVisible,
 CASE WHEN c.id='${uncategorizedId}' THEN '' ELSE coalesce(parent.name,c.name,'') END AS category,
 CASE WHEN parent.id IS NOT NULL THEN c.name ELSE '' END AS subcategory,coalesce(b.name,'') AS brand,
 v.promo_starts_at AS promoStarts,v.promo_ends_at AS promoEnds`;
const joins = `FROM variants v JOIN products p ON p.id=v.product_id
 LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN categories parent ON parent.id=c.parent_id
 LEFT JOIN brands b ON b.id=p.brand_id`;
export function catalogPage(storage: DurableObjectStorage, after: string) {
  return storage.sql.exec<CatalogRow>(`SELECT ${fields} ${joins} WHERE v.id>? ORDER BY v.id LIMIT 50`, after).toArray();
}
export function catalogRows(storage: DurableObjectStorage, products: string[]) {
  const rows: CatalogRow[] = [];
  let after = "";
  for (;;) {
    const page = storage.sql
      .exec<CatalogRow>(
        `SELECT ${fields} ${joins}
      WHERE p.id IN (SELECT value FROM json_each(?)) AND v.id>? ORDER BY v.id LIMIT 50`,
        JSON.stringify(products),
        after,
      )
      .toArray();
    rows.push(...page);
    if (page.length < 50) break;
    after = page.at(-1)?.id ?? "";
  }
  return rows;
}
export function baseRow(row: CatalogRow): BaseRow {
  return {
    stockRevision: row.stockRevision,
    values: {
      product: row.product,
      variant: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      subcategory: row.subcategory,
      brand: row.brand,
      unit: row.unit,
      price: row.price,
      oldPrice: row.oldPrice,
      stock: row.stock,
      visible: row.visible && row.productVisible ? "да" : "нет",
    },
  };
}
export function fileValues(base: BaseRow, currency: string) {
  return {
    ...base.values,
    price: Number(minorInput(Number(base.values.price), currency).replace(",", ".")),
    oldPrice:
      base.values.oldPrice === null ? 0 : Number(minorInput(Number(base.values.oldPrice), currency).replace(",", ".")),
    stock: base.values.stock === null ? "без учёта" : base.values.stock,
  };
}
export function normalize(value: TableValue | undefined) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("ru");
}
