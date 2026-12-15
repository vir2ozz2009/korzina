import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, chromium, expect } from "@playwright/test";

const key = "korzina:showcase:seller:example";
export async function verifyShowcaseBoundaries(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ordinary = await context.newPage();
  await ordinary.goto(`${baseURL}/brand/korzina.svg`);
  await ordinary.evaluate(() => {
    localStorage.setItem("ordinary-cart", "keep");
    localStorage.setItem("ordinary-draft", "keep draft");
  });
  await context.addCookies([{ name: "ordinary-session", value: "keep", url: baseURL }]);
  const page = await context.newPage();
  try {
    await page.goto(`${baseURL}/showcase/seller/products/milk`);
    await page.getByRole("textbox", { name: "Цена", exact: true }).fill("136,00");
    await context.route("https://t.me/**", (route) => route.fulfill({ body: "Telegram" }));
    const popupPromise = context.waitForEvent("page");
    await page.getByRole("link", { name: "Подключить свой магазин", exact: true }).click();
    const popup = await popupPromise;
    await popup.waitForURL("https://t.me/vir2ozz");
    await popup.close();
    await page.bringToFront();
    await expect(page.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("136,00");
    await page.getByRole("button", { name: "Начать заново", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Главная", exact: true })).toBeVisible();
    assert.deepEqual(
      await ordinary.evaluate(() => [
        localStorage.getItem("ordinary-cart"),
        localStorage.getItem("ordinary-draft"),
        document.cookie,
      ]),
      ["keep", "keep draft", "ordinary-session=keep"],
    );
    await page.goto(`${baseURL}/showcase/seller/products/milk`);
    await page.getByRole("textbox", { name: "Цена", exact: true }).fill("137,00");
    const confirmed = await page.evaluate((k) => localStorage.getItem(k), key);
    await page.evaluate((storageKey) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === storageKey) throw new DOMException("Full", "QuotaExceededError");
        return set.call(this, name, value);
      };
    }, key);
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page.getByText("Не удаётся сохранить пример в этом браузере", { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("137,00");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), confirmed);
    const blocked = await page.evaluate(() => {
      const results = [];
      for (const action of [
        () => {
          localStorage["ordinary-cart"] = "wrong";
        },
        () => document.cookie,
        () => new BroadcastChannel("korzina:orders:real:owner"),
        () => new WebSocket("wss://example.invalid/"),
      ]) {
        try {
          action();
          results.push(false);
        } catch {
          results.push(true);
        }
      }
      return results;
    });
    assert.deepEqual(blocked, [true, true, true, true]);
    assert.equal(await ordinary.evaluate(() => localStorage.getItem("ordinary-cart")), "keep");
  } finally {
    await context.close();
  }
  const unavailable = await browser.newContext();
  await unavailable.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Unavailable", "SecurityError");
      },
    }),
  );
  try {
    const p = await unavailable.newPage();
    await p.goto(`${baseURL}/showcase/seller`);
    await expect(p.getByText("Не удаётся сохранить пример в этом браузере", { exact: true }).first()).toBeVisible();
    await expect(p.getByRole("button", { name: "Повторить", exact: true })).toBeVisible();
    await expect(p.getByRole("link", { name: "Подключить свой магазин", exact: true })).toBeVisible();
  } finally {
    await unavailable.close();
  }
  const directory = await mkdtemp(join(tmpdir(), "seller-showcase-"));
  let profile = await chromium.launchPersistentContext(directory, {
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    viewport: { width: 390, height: 844 },
  });
  try {
    let p = await profile.newPage();
    await p.goto(`${baseURL}/showcase/seller/products/milk`);
    await p.getByRole("textbox", { name: "Цена", exact: true }).fill("135,00");
    await p.getByRole("textbox", { name: "Остаток", exact: true }).fill("7");
    await p.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(p).toHaveURL(/\/showcase\/seller\/products$/u);
    const before = await p.evaluate((k) => localStorage.getItem(k), key);
    await profile.close();
    profile = await chromium.launchPersistentContext(directory, {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
      viewport: { width: 390, height: 844 },
    });
    p = await profile.newPage();
    await p.clock.install({ time: new Date(Date.now() + 86400000) });
    await p.goto(`${baseURL}/showcase/seller/products/milk`);
    await expect(p.getByRole("textbox", { name: "Цена", exact: true })).toHaveValue("135,00");
    await expect(p.getByRole("textbox", { name: "Остаток", exact: true })).toHaveValue("7");
    assert.equal(await p.evaluate((k) => localStorage.getItem(k), key), before);
  } finally {
    await profile.close();
    await rm(directory, { recursive: true, force: true });
  }
  console.log(
    "SELLER-SHOWCASE: contact keeps draft, reset keeps ordinary state, browser guards, storage failure, persistent profile next day OK",
  );
}
