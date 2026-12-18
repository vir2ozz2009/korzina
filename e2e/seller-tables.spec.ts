import * as xlsx from "@e965/xlsx";
import { expect, test } from "./test";

test("SELL-TABLES: товары из Excel → предпросмотр → атомарное применение → потеря ответа/reload", async ({
  page,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith("http://127.0.0.1"), "Использует локальную сессию продавца");
  test.setTimeout(60_000);
  expect((await page.request.post("/__e2e/test2/seller")).status()).toBe(204);
  await page.goto("/seller/more?shop=test2&store=test2");
  await page.getByRole("button", { name: "Таблицы", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Таблицы", exact: true })).toBeVisible();
  const downloadable = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать товары", exact: true }).click();
  const downloaded = await downloadable,
    stream = await downloaded.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const book = xlsx.read(Buffer.concat(chunks), { type: "buffer" });
  const headers = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Товары, { header: 1 })[0];
  const name = `Учебный Excel ${Date.now()}`;
  book.Sheets.Товары = xlsx.utils.json_to_sheet([{ Название: name, Фасовка: "1 л", Цена: 22000, Остаток: 5 }], {
    header: headers,
  });
  const upload = {
    name: "products.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: xlsx.write(book, { type: "buffer", bookType: "xlsx" }),
  };
  await page.locator('input[type="file"]').setInputFiles(upload);
  await expect(page.getByRole("heading", { name: "Добавится 1, изменится 0" })).toBeVisible();
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  let writes = 0;
  let committed: () => void = () => {};
  const saved = new Promise<void>((resolve) => {
    committed = resolve;
  });
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/api\/seller\/tables\/apply\?/, async (route) => {
    writes++;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    committed();
    await gate;
    await route.abort("failed").catch(() => {});
  });
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await saved;
  await page.reload();
  release();
  await expect(page.getByRole("heading", { name: "Готово: добавлено 1, изменено 0" })).toBeVisible();
  expect(writes).toBe(1);
  await page.locator('input[type="file"]').setInputFiles(upload);
  await expect(page.getByRole("heading", { name: "Изменений нет", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Скачать заказы", exact: true }).click();
  const period = page.getByRole("dialog", { name: "Скачать заказы", exact: true });
  await expect(period.getByRole("radio", { name: "Месяц", exact: true })).toBeChecked();
  await period.getByRole("radio", { name: "Свои даты", exact: true }).check();
  await period.getByLabel("С", { exact: true }).fill("2099-12-18");
  await period.getByLabel("По", { exact: true }).fill("2099-12-19");
  await period.getByRole("button", { name: "Скачать", exact: true }).click();
  await expect(period.getByText("Заказов за этот период нет", { exact: true })).toBeVisible();
});

test("SELL-TABLES: демонстрационный кабинет не читает реальные таблицы", async ({ page, baseURL }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/seller/tables")) calls.push(request.url());
  });
  const response = await page.goto("/showcase/seller/tables");
  const origin = new URL(baseURL ?? page.url());
  if (origin.origin !== "https://demo.korzina.app" && !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
    // The isolated cabinet is intentionally unavailable on Workers preview hosts.
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Не найдено", { exact: true })).toBeVisible();
  } else await expect(page.getByText("Недоступно в демонстрации", { exact: true })).toBeVisible();
  expect(calls).toEqual([]);
});
