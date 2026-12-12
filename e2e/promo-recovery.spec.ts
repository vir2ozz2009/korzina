import { checkPromoReportRevocation } from "./promo-report-revocation";
import { expect, test } from "./test";

test("12.1 §1 · M4: промокод закрывает шторку Mini App даже без завершения анимации", async ({ page }) => {
  await page.addInitScript(() => {
    const noop = () => {};
    window.Telegram = {
      WebApp: {
        initData: "promo-mini-app-fixture",
        viewportHeight: 740,
        isExpanded: true,
        colorScheme: "light",
        BackButton: { show: noop, hide: noop, onClick: noop, offClick: noop },
        ready: noop,
        expand: noop,
        setHeaderColor: noop,
        setBackgroundColor: noop,
        onEvent: noop,
        offEvent: noop,
      },
    };
  });
  await page.route(/\/api\/auth\/(guest|telegram)(?:\?|$)/, (route) => route.fulfill({ json: { kind: "telegram" } }));
  const commands: string[] = [];
  let code = false;
  let quantity = 1;
  let revision = 0;
  const totalMinor = () => quantity * 55_000 - (code ? 11_000 : 0);
  await page.route(/\/api\/checkout\/summary(?:\?|$)/, (route) =>
    route.fulfill({ json: { currency: "VND", deliveryMinor: 0, totalMinor: totalMinor() } }),
  );
  await page.route(/\/api\/cart(?:\?|$)/, async (route) => {
    if (route.request().method() === "POST") {
      const input = route.request().postDataJSON();
      revision++;
      if (input.promoAction) {
        commands.push(input.promoAction);
        code = input.promoAction === "apply";
      } else quantity = input.quantity;
    }
    await route.fulfill({
      json: {
        revision,
        currency: "VND",
        count: quantity,
        lines: [
          {
            image: null,
            variantId: "fixture",
            productId: "fixture",
            name: "Учебный товар",
            unit: "шт.",
            quantity,
            priceMinor: 55_000,
            stock: 10,
            available: true,
          },
        ],
        itemsMinor: quantity * 55_000,
        totalMinor: totalMinor(),
        adjustments: code
          ? [{ kind: "code", sourceId: "fixture", code: "M4TEST", label: "Учебная скидка", amount: -11_000 }]
          : [],
        promo: code ? { code: "M4TEST", reason: "applied" } : {},
      },
    });
  });
  await page.goto("/cart?shop=test2");
  await page.addStyleTag({
    content:
      '[data-vaul-drawer][data-state="closed"],[data-vaul-overlay][data-state="closed"]{animation-play-state:paused!important}',
  });
  const open = page.getByRole("textbox", { name: "Промокод", exact: true });
  const dialog = page.getByRole("dialog");
  await open.fill("M4TEST");
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await expect(page.locator("[data-vaul-overlay]")).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Снять промокод" })).toBeFocused();
  await expect(page.locator(".r1-totals").getByText("Промокод", { exact: true })).toBeVisible();
  const total = page.locator(".r1-totals").getByText("К оплате", { exact: true }).locator("..");
  await expect(total).toContainText(/44\D000/);
  await page.screenshot({ path: "test-results/promo-M4-mini-app-390.png", animations: "disabled" });
  const plus = page.getByRole("button", { name: "Увеличить количество" });
  const minus = page.getByRole("button", { name: "Уменьшить количество" });
  await plus.click();
  await expect(total).toContainText(/99\D000/);
  await minus.click();
  await expect(total).toContainText(/44\D000/);
  await page.getByRole("button", { name: "Снять промокод" }).click();
  await expect(page.locator("[data-vaul-overlay]")).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(page.locator(".r1-totals").getByText("Промокод", { exact: true })).toHaveCount(0);
  await expect(total).toContainText(/55\D000/);
  await plus.click();
  await expect(total).toContainText(/110\D000/);
  expect(commands).toEqual(["apply", "remove"]);
});

test("12.1 §11 · K4c: отзыв права закрывает открытый отчёт и детализацию", ({ page }) =>
  checkPromoReportRevocation(page));
