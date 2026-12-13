export function productWord(count: number) {
  const last = count % 10;
  return count % 100 >= 11 && count % 100 <= 14
    ? "товаров"
    : last === 1
      ? "товар"
      : last >= 2 && last <= 4
        ? "товара"
        : "товаров";
}
