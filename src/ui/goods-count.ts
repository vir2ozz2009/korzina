export function goodsCount(count: number) {
  const form = new Intl.PluralRules("ru").select(count);
  return `${count} ${form === "one" ? "товар" : form === "few" ? "товара" : "товаров"}`;
}
