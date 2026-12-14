import type { AvailabilityDay, TimeChoice } from "../../shared/contracts/receiving-time";
export function availableOrderTimes(data: { mode: string; days: AvailabilityDay[] }, time: TimeChoice | null) {
  return data.days
    .flatMap<TimeChoice>((day) =>
      data.mode === "day"
        ? day.available
          ? [{ date: day.date }]
          : []
        : day.intervals.filter((slot) => slot.available).map((slot) => ({ date: day.date, slotId: slot.id })),
    )
    .filter((option) => option.date !== time?.date || option.slotId !== time?.slotId);
}
