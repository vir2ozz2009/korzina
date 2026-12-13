import { expect, it, vi } from "vitest";
import { formatBuyerReceivingTime, formatChatDate, formatOfferPeriod } from "./datetime";

const vn = "Asia/Ho_Chi_Minh";
const now = Date.parse("2026-12-10T18:30:00Z");

it("uses the shop's calendar across the local midnight and includes the previous year", () => {
  expect(formatChatDate(now, vn, "2026-12-11")).toBe("01:30");
  expect(formatChatDate(now, vn, "2026-12-12")).toBe("11 дек. · 01:30");
  expect(formatChatDate(Date.parse("2025-11-28T05:05:00Z"), vn, "2026-12-11")).toBe("28 нояб. 2025 · 12:05");
});

it("shows inclusive calendar dates without erasing a non-midnight end or a future start", () => {
  expect(formatOfferPeriod("2026-12-11", "2026-12-20", vn, now)).toBe("С 11 по 20 декабря");
  expect(formatOfferPeriod(null, Date.parse("2026-12-11T17:00:00Z"), vn, now)).toBe("До 11 декабря включительно");
  expect(formatOfferPeriod(null, Date.parse("2026-12-12T08:30:00Z"), vn, now)).toBe("До 12 декабря · 15:30");
  expect(formatOfferPeriod("2026-12-11", undefined, vn, now)).toBe("С 11 декабря · Без срока");
  expect(formatOfferPeriod("2026-12-30", "2027-01-03", vn, now)).toBe("С 30 декабря 2026 по 3 января 2027");
  expect(formatBuyerReceivingTime({ date: "2026-12-11", slotId: "12:00-14:00" })).toBe("11 декабря · 12:00–14:00");
});

it("Р5: относительный день получения берётся по календарю магазина", () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  try {
    expect(formatBuyerReceivingTime({ date: "2026-12-11", slotId: "12:00-14:00" }, vn)).toBe("Сегодня, 12:00–14:00");
    expect(formatBuyerReceivingTime({ date: "2026-12-12" }, vn)).toBe("Завтра");
  } finally {
    vi.useRealTimers();
  }
});
