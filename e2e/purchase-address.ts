import { expect, type Locator, type Page } from "@playwright/test";
export async function fillAddressDetails(scope: Page | Locator, apartment: string, required = true) {
  for (const [label, value] of Object.entries({ Квартира: apartment, Подъезд: "2", Этаж: "3", Домофон: "12" })) {
    const field = scope.getByRole("textbox", { name: required ? `${label} *` : label, exact: true });
    if (await field.isVisible()) await field.fill(value);
  }
}
export async function chooseDeliveryAddress(page: Page) {
  await page.getByRole("button", { name: /^Куда привезти/ }).click();
  const search = page.getByRole("dialog", { name: "Новый адрес" });
  await search.getByRole("searchbox").fill("28 Lê Lợi, Хошимин");
  await search.getByRole("button", { name: "Сохранить как написано", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Детали адреса" });
  await fillAddressDetails(details, "12А");
  await details.getByRole("textbox", { name: "Комментарий курьеру" }).fill("Позвоните у входа");
  await details.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(details).toBeHidden();
  const response = await page.request.get("/api/receiving?shop=test2");
  expect(await response.json()).toMatchObject({
    receiving: { address: "28 Lê Lợi, Хошимин", comment: "Позвоните у входа" },
    availability: { available: true, inZone: null },
  });
  return false;
}
