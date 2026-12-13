// stock is the total allowed SKU quantity, including the buyer's cart.
export function quantityState(variant: { available: boolean; stock: number | null }, quantity: number, lines = 0) {
  const max = variant.available ? Math.min(999, variant.stock ?? 999) : 0;
  const remaining = variant.stock === null ? null : Math.max(0, variant.stock - quantity);
  const reason = !variant.available
    ? "Нет в наличии"
    : remaining === 0
      ? "Больше нет"
      : quantity >= 999
        ? "Не больше 999 шт."
        : !quantity && lines >= 50
          ? "Не больше 50 товаров"
          : remaining !== null && remaining <= 5
            ? `Осталось ${remaining}`
            : "";
  return { max: !quantity && lines >= 50 ? 0 : max, reason };
}
