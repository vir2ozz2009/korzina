import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { browserAlert, setBrowserSound } from "../../browser-notifications";
import { BrowserNotifications } from "./BrowserNotifications";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
it("ДО-16: разрешение только по кнопке; закрытие запроса сохраняет возможность, запрет не повторяется", async () => {
  const request = vi.fn().mockResolvedValue("default");
  class Notifications {
    static permission: NotificationPermission = "default";
    static requestPermission = request;
  }
  vi.stubGlobal("Notification", Notifications);
  render(<BrowserNotifications store="test" account="a" />);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Разрешить уведомления" }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Разрешить уведомления" }).disabled).toBe(false),
  );
  request.mockImplementation(async () => {
    Notifications.permission = "denied";
    return "denied";
  });
  fireEvent.click(screen.getByRole("button", { name: "Разрешить уведомления" }));
  await screen.findByText("Уведомления запрещены в браузере");
  expect(screen.queryByRole("button", { name: "Разрешить уведомления" })).toBeNull();
});
it("ДО-16: звук сохраняется для аккаунта и магазина, API недоступен честно", () => {
  vi.stubGlobal("Notification", undefined);
  const view = render(<BrowserNotifications store="one" account="a" />);
  expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  view.unmount();
  render(<BrowserNotifications store="one" account="a" />);
  expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(false);
  expect(screen.getByText("Браузер не поддерживает уведомления")).toBeTruthy();
  cleanup();
  render(<BrowserNotifications store="two" account="a" />);
  expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
});
it("ДО-16: скрытая вкладка использует только системный звук и безопасный переход", () => {
  const created = vi.fn();
  class Notifications {
    static permission = "granted";
    onclick?: () => void;
    close() {}
    constructor(title: string, options: unknown) {
      created(title, options);
    }
  }
  vi.stubGlobal("Notification", Notifications);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
  setBrowserSound("test", "a", false);
  browserAlert("test", "a", "Магазин", { id: "receipt:1", kind: "receipt", number: 1 });
  expect(created).toHaveBeenCalledWith("Магазин · новый чек по заказу №1", { tag: "receipt:1", silent: true });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
});
