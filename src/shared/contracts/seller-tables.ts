import { z } from "zod";

export const tableColumns = {
  category: "Категория",
  subcategory: "Подкатегория",
  brand: "Бренд",
  name: "Название",
  description: "Описание",
  unit: "Фасовка",
  price: "Цена",
  oldPrice: "Старая цена",
  stock: "Остаток",
  visible: "Показывать",
  product: "Товар Korzina",
  variant: "Фасовка Korzina",
} as const;
export type TableField = keyof typeof tableColumns;
export type TableValue = string | number | null;
export type TableRow = { row: number; values: Partial<Record<TableField, TableValue>> };
export type TableIssue = { row: number; field: string; message: string };
export type TableChange = {
  newProduct?: boolean;
  row: number;
  product: string;
  variant: string;
  name: string;
  unit: string;
  field: TableField;
  before: TableValue;
  current: TableValue;
  value: TableValue;
  conflict: boolean;
  stockRevision?: number;
};
export type TablePreview = {
  empty?: boolean;
  id: string;
  version: string;
  expiresAt: number;
  added: number;
  changed: number;
  changes: TableChange[];
  errors: TableIssue[];
  warnings: TableIssue[];
  groups: string[];
  result?: {
    added: number;
    changed: number;
    revision: number;
    created?: { product: string; variant: string; row: number }[];
  };
};
export const tableApplyInput = z.strictObject({
  id: z.uuid(),
  version: z.uuid(),
  choice: z.enum(["current", "file"]),
});
export type TableApply = z.infer<typeof tableApplyInput>;
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/u)
  .refine((s) => {
    const value = new Date(`${s}T00:00:00Z`);
    return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === s;
  });
export const tableOrderPeriod = z.object({ from: date, to: date }).refine((p) => p.from <= p.to);
