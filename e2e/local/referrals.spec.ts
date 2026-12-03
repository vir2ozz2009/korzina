import { expect, test } from "../test";

test("13.4: seller conditions, guest cart through Telegram merge, invitation and private history", async ({
  browser,
  baseURL,
}) => {
  const seller = await browser.newContext({ baseURL });
  const inviter = await browser.newContext({ baseURL });
  const friend = await browser.newContext({ baseURL });
  try {
    expect((await seller.request.post("/__e2e/test2/seller")).ok()).toBeTruthy();
    const prior = await (await seller.request.get("/api/seller/referrals?store=test2")).json();
    expect(
      (
        await seller.request.post("/api/seller/referrals?store=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: { action: "save", expectedVersion: prior.program.version, terms: { discountMinor: 1, rewardMinor: 1 } },
        })
      ).ok(),
    ).toBeTruthy();
    const editor = await seller.newPage();
    await editor.goto("/seller/referrals?shop=test2&store=test2");
    await editor.getByLabel("Скидка другу", { exact: true }).fill("20000");
    await editor.getByLabel("Награда пригласившему", { exact: true }).fill("30000");
    await editor.getByRole("button", { name: /^(Включить|Сохранить)$/ }).click();
    await expect(editor.getByText("Действует", { exact: true })).toBeVisible();
    expect((await inviter.request.post("/__e2e/test2/buyer")).ok()).toBeTruthy();
    const invitation = await (await inviter.request.get("/api/referrals?shop=test2")).json();
    const inviterPage = await inviter.newPage();
    await inviterPage.goto("/profile/referrals?shop=test2");
    await expect(inviterPage.getByRole("heading", { name: /Другу —/ })).toContainText("30");
    expect(
      (
        await friend.request.post("/api/auth/guest?shop=test2", {
          headers: { "Idempotency-Key": crypto.randomUUID() },
          data: {},
        })
      ).ok(),
    ).toBeTruthy();
    const added = await friend.request.post("/api/cart?shop=test2", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { variantId: "sku-01", quantity: 1, expectedRevision: 0 },
    });
    expect(added.ok()).toBeTruthy();
    const before = await added.json();
    expect((await friend.request.post("/__e2e/test2/buyer")).ok()).toBeTruthy();
    const guestMerged = await (await friend.request.get("/api/cart?shop=test2")).json();
    expect(
      guestMerged.lines.map((line: { variantId: string; quantity: number }) => [line.variantId, line.quantity]),
    ).toEqual(before.lines.map((line: { variantId: string; quantity: number }) => [line.variantId, line.quantity]));
    const page = await friend.newPage();
    await page.goto(`/invite/${invitation.token}?shop=test2`);
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
    await expect(page).toHaveURL(/\/cart\?shop=test2/);
    await expect(page.locator(".ref-cart-offer")).toContainText("За приглашение");
    await expect(page.getByRole("button", { name: "Выбрать предложение" })).toBeVisible();
    const after = await (await friend.request.get("/api/cart?shop=test2")).json();
    expect(after.lines.map((line: { variantId: string; quantity: number }) => [line.variantId, line.quantity])).toEqual(
      before.lines.map((line: { variantId: string; quantity: number }) => [line.variantId, line.quantity]),
    );
    await page.reload();
    await expect(page.locator(".ref-cart-offer")).toBeVisible();
    await inviterPage.reload();
    await expect(inviterPage.getByText("Ждём заказ", { exact: true })).toBeVisible();
    await expect(inviterPage.locator(".ref-buyer")).not.toContainText("Учебный друг");
  } finally {
    await Promise.all([seller.close(), inviter.close(), friend.close()]);
  }
});
