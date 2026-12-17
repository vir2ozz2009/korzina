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
it("prepares one exchange when opening login, without opening a browsing context", async () => {
  const open = vi.spyOn(window, "open");
  let resolve!: (value: unknown) => void;
  mocks.start.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  startContactLogin("link", 64);
  startContactLogin("link", 64);
  expect(mocks.start).toHaveBeenCalledTimes(1);
  expect(mocks.start).toHaveBeenCalledWith(expect.any(AbortSignal), 64);
  const attempt = takeContactOpening();
  resolve({ exchange: "test", url: "https://t.me/test?start=x", expiresAt: Date.now() + 300_000 });
  await attempt?.result;
  expect(open).not.toHaveBeenCalled();
  expect(mocks.save).toHaveBeenLastCalledWith("contact", expect.objectContaining({ mode: "link" }));
});
it("cancel aborts preparation; late results never save an attempt", async () => {
  let resolve!: (value: unknown) => void;
  mocks.start.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const attempt = createContactOpening("telegram");
  attempt.cancel();
  expect(mocks.start.mock.calls[0][0].aborted).toBe(true);
  resolve({ exchange: "old", url: "https://t.me/test", expiresAt: Date.now() + 300_000 });
  await expect(attempt.result).rejects.toThrow("Отменено");
  expect(mocks.save).not.toHaveBeenCalled();
});
it("preparation errors reach the login sheet without trying to open a window", async () => {
  const open = vi.spyOn(window, "open");
  mocks.start.mockRejectedValue(new Error("Сеть недоступна"));
  await expect(createContactOpening("telegram").result).rejects.toThrow("Сеть недоступна");
  expect(open).not.toHaveBeenCalled();
});
