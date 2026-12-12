import { afterEach, expect, it, vi } from "vitest";
import { createContactOpening, startContactLogin, takeContactOpening } from "./direct-login";

const mocks = vi.hoisted(() => ({ start: vi.fn(), save: vi.fn() }));
vi.mock("./telegram-login", () => ({ startBrowserLogin: mocks.start }));
vi.mock("../../app/telegram/launch", () => ({ telegramLaunch: false }));
vi.mock("../../shared/telegram-browser-attempt", () => ({
  saveTelegramAttempt: mocks.save,
  telegramReturnPath: () => "/cart",
}));
afterEach(() => {
  takeContactOpening()?.cancel();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
function popup() {
  const replace = vi.fn(),
    close = vi.fn();
  const open = vi.spyOn(window, "open").mockReturnValue({
    closed: false,
    document: document.implementation.createHTMLDocument(),
    location: { replace },
    close,
  } as unknown as Window);
  return { open, replace, close };
}
it("opens synchronously before delayed start; duplicate clicks share one exchange/window", async () => {
  const view = popup();
  let resolve!: (value: unknown) => void;
  mocks.start.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  startContactLogin("link", 64);
  startContactLogin("link", 64);
  expect(view.open).toHaveBeenCalledTimes(1);
  expect(mocks.start).toHaveBeenCalledTimes(1);
  expect(view.replace).not.toHaveBeenCalled();
  const attempt = takeContactOpening();
  resolve({ exchange: "test", url: "https://t.me/test?start=x", expiresAt: Date.now() + 300_000 });
  await attempt?.result;
  expect(view.replace).toHaveBeenCalledWith("https://t.me/test?start=x");
  expect(mocks.save).toHaveBeenLastCalledWith("contact", expect.objectContaining({ mode: "link" }));
});
it("cancel closes the reserved window and late start never navigates or saves an attempt", async () => {
  const view = popup();
  let resolve!: (value: unknown) => void;
  mocks.start.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const attempt = createContactOpening("telegram");
  attempt.cancel();
  resolve({ exchange: "old", url: "https://t.me/test", expiresAt: Date.now() + 300_000 });
  await expect(attempt.result).rejects.toThrow("Отменено");
  expect(view.close).toHaveBeenCalled();
  expect(view.replace).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
});
it("blocked window reports a retryable failure without creating an unused exchange", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  await expect(createContactOpening("telegram").result).rejects.toThrow("Разрешите открытие окна");
  expect(mocks.start).not.toHaveBeenCalled();
});
