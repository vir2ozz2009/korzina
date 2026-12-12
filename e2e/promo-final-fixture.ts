import type { Cart } from "../src/shared/contracts/cart";
import type { Page } from "./test";

const cartApi = /\/api\/cart(?:\?|$)/;
const pickup = { address: "Учебный самовывоз", hours: "09:00–20:00" };
const availability = { available: true, mode: "pickup", pickup };
export async function promoFinalBuyer(
  page: Page,
  initial: string,
  initialReason = "applied",
  listed: () => NonNullable<NonNullable<Cart["promo"]>["codes"]>["items"] = () => [],
) {
  let code = initial;
  let revision = 1;
  const totals = { WELL15: 85_000, SECOND: 80_000 } as Record<string, number>;
  const totalMinor = () => totals[code] ?? 100_000;
  await page.route(/\/api\/auth\/(guest|telegram|contact)(?:\?|$)/, (route) =>
    route.fulfill({ json: { kind: "telegram", telegramLinked: true } }),
  );
  await page.route(/\/api\/checkout\/summary(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        currency: "VND",
        acceptingOrders: true,
        shortMinor: 0,
        deliveryMinor: 0,
        totalMinor: totalMinor(),
        availability,
      },
    }),
  );
  await page.route(/\/api\/receiving(?:\?|$)/, (route) =>
    route.fulfill({ json: { revision, pickup, receiving: { mode: "pickup" }, acceptingOrders: true, availability } }),
  );
  const commands: string[] = [];
  await page.route(cartApi, async (route) => {
    let alternative: object | undefined;
    if (route.request().method() === "POST") {
      const input = route.request().postDataJSON();
      commands.push(`${input.promoAction}:${input.code}`);
      if (!totals[input.code]) {
        return route.fulfill({
          status: 400,
          json: {
            error: { code: "VALIDATION", message: "Промокод не применён", details: { promo: { reason: "unknown" } } },
          },
        });
      }
      if (input.promoAction === "compare")
        alternative = { code: input.code, reason: "applied", totalMinor: totals[input.code] };
      else {
        code = input.code;
        revision++;
      }
    }
    return route.fulfill({
      json: {
        revision,
        currency: "VND",
        count: 2,
        lines: [
          {
            image: null,
            variantId: "fixture",
            productId: "fixture",
            name: "Учебный товар",
            unit: "шт.",
            quantity: 2,
            priceMinor: 50_000,
            stock: 10,
            available: true,
          },
        ],
        itemsMinor: 100000,
        totalMinor: totalMinor(),
        adjustments: code
          ? [
              {
                kind: "promotion",
                sourceId: "discount",
                label: "Скидка",
                amount: totalMinor() - 100000,
                code: initialReason === "applied" || code !== initial ? code : undefined,
              },
            ]
          : [],
        promo: {
          ...(code && { code, reason: code === initial ? initialReason : "applied" }),
          alternative,
          codes: { items: listed(), applicableCount: listed().filter((item) => item.applicableNow).length },
        },
      },
    });
  });
  return { commands };
}
