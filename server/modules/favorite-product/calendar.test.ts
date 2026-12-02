import { expect, it } from "vitest";
import { selectionCalendar } from "./calendar";

it("ЛТ-03/06: shop day boundaries are calendar days across DST for immediate and scheduled choices", () => {
  const now = Date.parse("2026-03-07T23:50:00-05:00");
  const zone = "America/New_York";
  expect(selectionCalendar(now, zone, { startMode: "next-day", durationDays: 1, changeDays: 3 })).toMatchObject({
    startAt: Date.parse("2026-03-08T00:00:00-05:00"),
    endAt: Date.parse("2026-03-09T00:00:00-04:00"),
    nextChangeAt: Date.parse("2026-03-10T00:00:00-04:00"),
  });
  expect(selectionCalendar(now, zone, { startMode: "immediate", durationDays: 1, changeDays: 1 })).toMatchObject({
    startAt: now,
    endAt: Date.parse("2026-03-08T00:00:00-05:00"),
    nextChangeAt: Date.parse("2026-03-08T00:00:00-05:00"),
  });
});
