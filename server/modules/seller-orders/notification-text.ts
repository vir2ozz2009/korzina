// Telegram decoration stays outside buyerEvent, which also supplies the in-page toast.
export function telegramEvent(title: string) {
  return title
    .split("\n")
    .map((line) => {
      const icon =
        /^(Доплатите |Чек не подошёл|Магазин предлагает замену|Подойдёт другое время\?|Новый заказ|Новый чек на проверке|Покупатель изменил заказ|Покупатель просит другое время|Заказ №\d+ ждёт|Чек по заказу №\d+ ждёт)/u.test(
          line,
        )
          ? "🟡"
          : /^(Заказ получен|Выдан ·)/u.test(line)
            ? "✅"
            : /^(Магазин отменил заказ|Вы отменили заказ|Покупатель отменил заказ|Заказ отменён|Отменён ·)/u.test(line)
              ? "❌"
              : /^\d+ нов(ое сообщение|ых сообщения|ых сообщений)$/u.test(line)
                ? "💬"
                : "";
      return icon ? `${icon} ${line}` : line;
    })
    .join("\n");
}

export function colleagueEvent(kind: string, name = "Сотрудник") {
  const action =
    (
      {
        "order.accept": "Принят",
        "order.markReady": "Собран",
        "order.handOver": "Передан курьеру",
        "order.complete": "Выдан",
        "order.markPickedUp": "Выдан",
        "order.markRefundReturned": "Возврат отмечен",
      } as Record<string, string>
    )[kind] ?? (/cancel/u.test(kind) ? "Отменён" : /Payment|Transfer/u.test(kind) ? "Оплата подтверждена" : "Изменён");
  return `${action} · ${name}`;
}
