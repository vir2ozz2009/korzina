import {
  type TableField,
  type TableIssue,
  type TableRow,
  tableColumns,
} from "../../../src/shared/contracts/seller-tables";
import { parseMinorInput } from "../../../src/shared/money";
import { normalize } from "./catalog";

export const commonFields: TableField[] = ["category", "subcategory", "brand", "name", "description"];
export function parseRows(input: TableRow[], currency: string) {
  const rows: TableRow[] = [],
    errors: TableIssue[] = [];
  for (const item of input) {
    const values = { ...item.values };
    for (const field of Object.keys(tableColumns) as TableField[])
      if (field !== "description" && typeof values[field] === "string") values[field] = String(values[field]).trim();
    const error = (field: TableField, message: string) =>
      errors.push({ row: item.row, field: tableColumns[field], message });
    for (const field of ["price", "oldPrice"] as const)
      if (values[field] !== undefined) {
        const text = String(values[field]);
        const amount = /\s/u.test(text) ? undefined : parseMinorInput(text, currency);
        if (amount === undefined) error(field, "Укажите неотрицательное число с точностью валюты");
        else values[field] = field === "oldPrice" && amount === 0 ? null : amount;
      }
    if (values.stock !== undefined) {
      if (normalize(values.stock) === "без учёта") values.stock = null;
      else if (!/^\d+$/u.test(String(values.stock)) || !Number.isSafeInteger(Number(values.stock)))
        error("stock", "Укажите целое число или «без учёта»");
      else values.stock = Number(values.stock);
    }
    if (values.visible !== undefined) {
      const visible = normalize(values.visible);
      if (visible !== "да" && visible !== "нет") error("visible", "Укажите «да» или «нет»");
      else values.visible = visible;
    }
    for (const [field, limit] of [
      ["category", 120],
      ["subcategory", 120],
      ["brand", 120],
      ["unit", 120],
      ["name", 150],
      ["description", 2500],
    ] as const)
      if (String(values[field] ?? "").length > limit) error(field, `Не больше ${limit} символов`);
    if (!values.product) {
      if (!values.name) error("name", "Укажите название");
      if (values.variant) error("variant", "Нет отметки товара");
    }
    if (!values.variant && values.price === undefined) error("price", "Укажите цену");
    if (values.subcategory && !values.category) error("subcategory", "Укажите категорию");
    rows.push({ row: item.row, values });
  }
  return { rows, errors };
}
export function productKey(row: TableRow) {
  return JSON.stringify(
    row.values.product
      ? ["existing", row.values.product]
      : ["new", ...["category", "subcategory", "brand", "name"].map((f) => normalize(row.values[f as TableField]))],
  );
}
export function rowSignature(row: TableRow) {
  return JSON.stringify(
    Object.keys(tableColumns)
      .filter((f) => row.values[f as TableField] !== undefined)
      .map((f) => [f, row.values[f as TableField]]),
  );
}
