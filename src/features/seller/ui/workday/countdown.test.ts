import { expect, it } from "vitest";
import { countdown } from "./countdown";

it("SH-03: отсчёт по поясу магазина, полное окно, одно время, границы и невалидное значение", () => {
  const at = (time: string) => Date.parse(`2026-12-09T${time}:00Z`);
  expect(countdown("2026-12-09", "14:00-16:00", "Asia/Ho_Chi_Minh", at("06:20"))).toBe("через 40 мин");
  expect(countdown("2026-12-09", "14:00-16:00", "Asia/Ho_Chi_Minh", at("07:00"))).toBe("Окно началось");
  expect(countdown("2026-12-09", "14:00-16:00", "Asia/Ho_Chi_Minh", at("08:00"))).toBe("Окно началось");
  expect(countdown("2026-12-09", "14:00-16:00", "Asia/Ho_Chi_Minh", at("09:00"))).toBe("Окно закончилось");
  expect(countdown("2026-12-09", "18:00", "Asia/Ho_Chi_Minh", at("09:00"))).toBe("через 2 ч");
  expect(countdown("2026-12-09", "18:00", "Asia/Ho_Chi_Minh", at("11:00"))).toBe("Время наступило");
  for (const invalid of ["", "25:00", "16:00-14:00", "уточняется"])
    expect(countdown("2026-12-09", invalid, "Asia/Ho_Chi_Minh", at("06:20"))).toBe("");
});
