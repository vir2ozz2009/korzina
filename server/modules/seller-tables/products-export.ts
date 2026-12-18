import { tableColumns } from "../../../src/shared/contracts/seller-tables";
import type { ShopEnv } from "../../shop/env";
import { catalogImage } from "../catalog/images";
import { baseRow, catalogPage, fileValues } from "./catalog";
import { armTableCleanup } from "./cleanup";
import { workbookLibrary, writeWorkbook } from "./workbook";

export const day = 86_400_000;
export async function exportProducts(env: ShopEnv["Bindings"]) {
  const xlsx = await workbookLibrary();
  const { storage, shop } = env;
  const now = Date.now(),
    expires = now + 30 * day,
    id = crypto.randomUUID();
  const rows: (string | number | null)[][] = [];
  const currency = storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  storage.transactionSync(() => {
    storage.sql.exec(
      "INSERT INTO table_bases(id,created_at,expires_at,currency) VALUES(?,?,?,?)",
      id,
      now,
      expires,
      currency,
    );
    armTableCleanup(storage, expires);
    let after = "";
    for (;;) {
      const page = catalogPage(storage, after);
      const products = JSON.stringify([...new Set(page.map((r) => r.product))]);
      const photos = storage.sql
        .exec<{ product: string; id: string }>(
          `SELECT product_id AS product,media_id AS id FROM product_photos WHERE product_id IN (SELECT value FROM json_each(?)) ORDER BY product_id,position`,
          products,
        )
        .toArray();
      for (const row of page) {
        const saved = baseRow(row),
          values = fileValues(saved, currency);
        storage.sql.exec(
          "INSERT INTO table_base_rows(base,id,product,data) VALUES(?,?,?,?)",
          id,
          row.id,
          row.product,
          JSON.stringify(saved),
        );
        const images = photos
          .filter((p) => p.product === row.product)
          .slice(0, 12)
          .map((p) => catalogImage(p.id, shop.id, env.media.MEDIA_PUBLIC_URL)?.src ?? "");
        rows.push([
          ...Object.keys(tableColumns).map((key) => values[key as keyof typeof tableColumns]),
          ...Array.from({ length: 12 }, (_, i) => images[i] ?? ""),
        ]);
      }
      if (page.length < 50) break;
      after = page.at(-1)?.id ?? "";
    }
  });
  const alarm = await storage.getAlarm();
  if (alarm === null || alarm > expires) await storage.setAlarm(expires);
  return writeWorkbook(
    xlsx,
    [
      {
        name: "Товары",
        rows: [[...Object.values(tableColumns), ...Array.from({ length: 12 }, (_, i) => `Фото ${i + 1}`)], ...rows],
      },
      {
        name: "Как заполнить",
        rows: [
          ["Пустая ячейка ничего не меняет"],
          ["Чтобы убрать с витрины, поставьте „нет“ в „Показывать“"],
          ["Строка без отметки Korzina — новый товар"],
          ["Удаления через файл нет. Пропущенные строки сохраняются"],
          ["Фото 1 … Фото 12", "Только для справки. Фото меняются в редакторе товара"],
          ["Валюта", currency],
          ["Дата выгрузки", new Date(now).toISOString()],
          ["Срок файла", new Date(expires).toISOString()],
          ["Категория / Подкатегория", "Названия до 120 символов; подкатегория указывается вместе с категорией"],
          ["Бренд", "Название до 120 символов"],
          ["Название", "От 1 до 150 символов; одинаковое во всех фасовках товара"],
          ["Описание", "До 2500 символов; пустая ячейка сохраняет прежнее"],
          ["Фасовка", "Уникальное название до 120 символов; до 20 фасовок товара"],
          ["Цена", "Неотрицательное число в валюте магазина; без разделителей тысяч"],
          ["Показывать", "да или нет; остаток и пауза продаж учитываются отдельно"],
          [
            "Товар Korzina / Фасовка Korzina",
            "Сохраняйте отметки существующего. Для новой фасовки заполните только отметку товара",
          ],
          ["Лист Korzina", "Сохраняйте этот лист при правке и скачивании из Google Sheets"],
          ["Следующие правки", "После применения скачайте свежие товары"],
          ["Старая цена", "0 убирает старую цену; положительная выше новой"],
          ["Остаток", "Целое число от 0 либо «без учёта»"],
          ["Пример (не импортируется)", "Овощи", "Томаты", "1 кг", "100"],
        ],
      },
      { name: "Korzina", rows: [["SELL-TABLES-1", id, shop.id, currency, String(now), String(expires)]] },
    ],
    currency,
  );
}
