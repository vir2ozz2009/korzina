export const sortOptions = [
  ["default", "По умолчанию"],
  ["price-asc", "Сначала дешевле"],
  ["price-desc", "Сначала дороже"],
  ["name", "По названию"],
] as const;
const plural = new Intl.PluralRules("ru");
const forms = { zero: "товаров", one: "товар", two: "товара", few: "товара", many: "товаров", other: "товаров" };
export function countLabel(n: number) {
  return `${n} ${forms[plural.select(n)]}`;
}
