const labels: Record<string, string> = {
  reserved: "Зарезервировано в заказе",
  reserved_again: "Резерв восстановлен после изменения заказа",
  spent: "Списано за заказ",
  released: "Резерв освобождён",
  restored: "Кэшбэк возвращён",
  credited: "Начислено за заказ",
  corrected: "Корректировка после возврата товаров",
  correction_covered: "Корректировка удержана из нового начисления",
  correction_reversed: "Корректировка отменена",
};
export function cashbackHistoryLabel(kind: string, reason: string) {
  return labels[kind] ?? (reason !== kind ? reason : "Операция кэшбэка");
}
export function cashbackHistoryAmount(kind: string, amount: number) {
  return ["reserved", "reserved_again", "spent"].includes(kind) ? -Math.abs(amount) : amount;
}
