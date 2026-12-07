import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReviewEditor } from "./ReviewEditor";
import { renderReviews } from "./testing";

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("О-13/18: accessible five stars, no extra labels; counter 1799/1800/2000/2001 Unicode points", async () => {
  await renderReviews(
    <ReviewEditor
      number={1}
      line="sku-01"
      name="Томаты"
      pack="500 г"
      settings={{ enabled: true, comments: true, version: 0 }}
      close={() => {}}
    />,
  );
  const field = await screen.findByLabelText("Комментарий — необязательно");
  expect(screen.getByRole("radiogroup", { name: "Ваша оценка" })).toBeTruthy();
  expect(screen.queryByText("Оценка товара")).toBeNull();
  expect(screen.queryByText("Одна оценка на товар — её можно изменить")).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "4 из 5" }));
  for (const n of [1799, 1800, 2000, 2001]) {
    fireEvent.change(field, { target: { value: "😀".repeat(n) } });
    expect(screen.queryByText(`${n} / 2000`) !== null).toBe(n >= 1800);
    expect((field as HTMLTextAreaElement).value).toBe("😀".repeat(n));
    expect((screen.getByRole("button", { name: "Отправить" }) as HTMLButtonElement).disabled).toBe(n > 2000);
  }
  expect(screen.getByText("Не больше 2000 символов")).toBeTruthy();
});
it("О-13/14: failed network keeps input, check reuses original key; browser storage excludes text", async () => {
  let writes = 0;
  const keys: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      if (String(_url).includes("/result")) return Response.json({ outcome: null });
      keys.push(init.headers["Idempotency-Key"]);
      if (++writes === 1) throw new TypeError("network");
      return Response.json({
        outcome: { action: "save", id: "r1", productId: "p1" },
        current: { settings: { enabled: true, comments: true, version: 0 }, eligible: true, items: [] },
      });
    }),
  );
  const close = vi.fn();
  await renderReviews(
    <ReviewEditor
      number={2}
      line="sku-01"
      name="Томаты"
      pack="500 г"
      settings={{ enabled: true, comments: false, version: 0 }}
      close={close}
    />,
  );
  const field = await screen.findByLabelText("Комментарий — необязательно");
  fireEvent.click(screen.getByRole("radio", { name: "5 из 5" }));
  fireEvent.change(field, { target: { value: "Секретный текст отзыва" } });
  fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
  await screen.findByText("Не удалось подтвердить результат");
  expect((field as HTMLTextAreaElement).value).toBe("Секретный текст отзыва");
  expect(JSON.stringify(sessionStorage)).not.toContain("Секретный текст");
  fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});
