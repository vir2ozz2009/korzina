import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { emptyCart, filledCart, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

const token = "44444444-4444-4444-8444-444444444444";
const terms = {
  currency: "VND",
  promotions: true,
  telegram: true,
  available: true,
  program: { version: 1, active: true, terms: { discountMinor: 20000, rewardMinor: 30000 } },
};
beforeAll(() => preloadStorefrontRoutes("/invite/$token", "/profile/referrals"));
it("does not accept on public view; reconciles an unknown command using its previous key", async () => {
  let accepts = 0,
    results = 0;
  await storefront(`/invite/${token}`, (url, init) => {
    if (url.pathname.startsWith("/api/referrals/terms/")) return Response.json(terms);
    if (url.pathname === "/api/auth/contact") return Response.json({ telegramLinked: true, phone: null, region: "VN" });
    if (url.pathname === "/api/cart") return Response.json(filledCart);
    if (url.pathname === "/api/referrals/accept") {
      expect(url.searchParams.get("shop")).toBe("test2");
      accepts++;
      return Response.json({ error: { message: "Нет связи" } }, { status: 503 });
    }
    if (url.pathname === "/api/referrals/result") {
      results++;
      expect(JSON.parse(String(init?.body))).toHaveProperty("key");
      return Response.json({ result: { id: "accepted", discountMinor: 20000 } });
    }
    return Response.json({});
  });
  await screen.findByRole("button", { name: "Продолжить" });
  expect(accepts).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Продолжить" }));
  fireEvent.click(await screen.findByRole("button", { name: "Проверить" }));
  await waitFor(() => expect(results).toBe(1));
  expect(accepts).toBe(1);
});
it("shows neutral friends and promised reward, keeps copy retry and hides sending without native share", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async () => {
        throw new Error("Clipboard denied");
      },
    },
  });
  await storefront("/profile/referrals", (url) => {
    if (url.pathname === "/api/auth/contact") return Response.json({ telegramLinked: true, phone: null, region: "VN" });
    if (url.pathname === "/api/cart") return Response.json(emptyCart);
    if (url.pathname === "/api/referrals")
      return Response.json({
        ...terms,
        token,
        items: [{ id: "friend", name: "Друг 1", status: "Ждём заказ", rewardMinor: 25000 }],
        nextCursor: null,
      });
    return Response.json({});
  });
  expect(await screen.findByText("Друг 1")).toBeTruthy();
  expect(screen.getByText(/Обещанная награда/).textContent).toMatch(/25/);
  expect(screen.queryByRole("button", { name: "Пригласить друга" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Скопировать ссылку" }));
  expect(await screen.findByRole("button", { name: "Не удалось скопировать. Повторить" })).toBeTruthy();
});
