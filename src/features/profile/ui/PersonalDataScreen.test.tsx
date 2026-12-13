import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { storefront } from "../../../testing/storefront";

it("Р5-04: исходные/откаченные значения выключают сохранение; отказ ухода и ошибка сохраняют ввод; успех обновляет шапку", async () => {
  let person = {
    name: "Анна Ковалёва",
    phone: "+84912345678",
    revision: 1,
    telegramLinked: true,
    summary: { waiting: true, unread: 2, offers: 0 },
    sellerCabinet: false,
    platformAdmin: false,
    region: "VN",
  };
  let fail = true;
  const router = await storefront("/profile/data", (url, init) => {
    if (url.pathname === "/api/profile") {
      if (init?.method === "POST") {
        if (fail)
          return Response.json(
            { error: { code: "VALIDATION", message: "Не удалось сохранить данные" } },
            { status: 400 },
          );
        const input = JSON.parse(String(init.body));
        person = { ...person, name: input.name, phone: input.phone, revision: 2 };
      }
      return Response.json(person);
    }
    if (url.pathname === "/api/auth/contact")
      return Response.json({ telegramLinked: true, phone: person.phone, region: "VN" });
    return Response.json({});
  });
  const save = await screen.findByRole("button", { name: "Сохранить" });
  const name = screen.getByRole("textbox", { name: "Имя" });
  expect((save as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(name, { target: { value: "Анна" } });
  expect((save as HTMLButtonElement).disabled).toBe(false);
  fireEvent.change(name, { target: { value: person.name } });
  expect((save as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(name, { target: { value: "Новое имя" } });
  fireEvent.click(screen.getByRole("button", { name: "Назад" }));
  expect(await screen.findByRole("dialog", { name: "Выйти без сохранения?" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(save);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect((name as HTMLInputElement).value).toBe("Новое имя");
  fail = false;
  fireEvent.click(save);
  await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(true));
  await router.navigate({ to: "/profile" });
  expect(await screen.findByText("Новое имя")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Новое имя/ }));
  expect(await screen.findByRole("textbox", { name: "Имя" })).toHaveProperty("value", "Новое имя");
  expect((screen.getByRole("button", { name: "Сохранить" }) as HTMLButtonElement).disabled).toBe(true);
});
