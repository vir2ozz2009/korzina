import { getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { expect, it } from "vitest";
import * as schema from "../../shop/schema";
import { buyerMergeSteps } from "./merge";

const exceptions = {
  table_previews:
    "Предпросмотр принадлежит сотруднику. Слияние покупателя не переносит доступ к файлу или исходу команды.",
  table_import_history: "Автор загрузки — продавец; история не меняет автора при слиянии покупателей.",
  applications:
    "Заявки создаются только Telegram-покупателю; гостевых заявок нет и перенос между Telegram-аккаунтами не поддерживается.",
  application_events: "Авторы сообщений сохраняются как бизнес-история; гость не может писать в заявку.",
  broadcasts:
    "Инициатор рассылки — продавец, не покупатель. Снимок Telegram-чатов фиксируется при старте; merge не создаёт адресатов и повторных доставок.",
  regular_subscriptions:
    "Настройка существует только у Telegram-аккаунта. Слияние гостя не переносит выбор и не запускает отсчёт; настройка Telegram-аккаунта сохраняется.",
  referral_links:
    "Ссылка создаётся только подтверждённой Telegram-личности. Штатный merge переносит гостя в Telegram; у гостя нет ссылки или участия в программе.",
  buyer_order_events: "События связаны с заказом. Идентификатор автора остаётся частью истории.",
  buyer_order_revisions: "Ревизии обоих покупателей обновляет триггер переноса заказа.",
  checkout_quotes: "Временный расчёт оформляется заново после смены сессии.",
  customer_telegram_exchanges: "Код обмена принадлежит исходной сессии и расходуется при входе.",
  promo_offers: "Автор предложения — продавец, а не покупатель. При входе покупателя автор не меняется.",
  personal_issue_batches: "Автор партии — продавец; получатели указаны в строках партии.",
  personal_offer_events: "Автор события — продавец, не покупатель.",
  favorite_product_program_events: "Автор события — продавец, не покупатель.",
  sessions: "Исходные гостевые сессии отзываются в транзакции входа.",
};

it("R3: каждая таблица с покупателем в схеме покрыта слиянием или объяснённым исключением", () => {
  const tables = Object.values(schema).filter((table) => is(table, SQLiteTable));
  const tableNames = tables.map(getTableName);
  const handled = [...buyerMergeSteps.flatMap(({ tables }) => [...tables]), ...Object.keys(exceptions)];
  expect(new Set(handled).size).toBe(handled.length);
  expect(tableNames).toEqual(expect.arrayContaining(handled));

  const missing = tables
    .filter((table) =>
      Object.values(getTableColumns(table)).some(({ name }) =>
        /(?:^|_)(customer|owner|subject|actor)(?:_id)?$/.test(name),
      ),
    )
    .map(getTableName)
    .filter((name) => !handled.includes(name));
  expect(missing).toEqual([]);
});
