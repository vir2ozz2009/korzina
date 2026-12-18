import { expect, type Page } from "./test";

export async function expectCatalogLeaveActionsFit(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const fontSize of [16, 24]) {
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = `${size}px`;
      }, fontSize);
      for (const label of ["Продолжить редактирование", "Выйти"]) {
        const action = page.getByRole("dialog", { name: "Выйти без сохранения?" }).getByRole("button", {
          name: label,
          exact: true,
        });
        expect(
          await action.evaluate((button) => {
            const bounds = button.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(button);
            return [...range.getClientRects()].every(
              (rect) =>
                rect.left >= bounds.left - 1 &&
                rect.right <= bounds.right + 1 &&
                rect.top >= bounds.top - 1 &&
                rect.bottom <= bounds.bottom + 1,
            );
          }),
          `${label}: ${width}px, font ${fontSize}px`,
        ).toBe(true);
      }
    }
  }
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  await page.setViewportSize({ width: 390, height: 844 });
}
