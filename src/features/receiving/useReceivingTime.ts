import { useEffect, useRef } from "react";
import { isTimeAvailable, requiresReceivingTime } from "../../shared/receiving-hours";
import { type ReceivingState, useAvailability, useSaveTime } from "./api";

export function useReceivingTime(data: ReceivingState | undefined, enabled = true) {
  const schedule = useAvailability(enabled ? data?.receiving?.mode : undefined);
  const { mutate, variables, isPending, error, reset } = useSaveTime();
  const saved = data?.time ?? null;
  const revision = data?.revision;
  const availability = schedule.data;
  const schedulingLater = !!availability && !requiresReceivingTime(availability.mode, availability.days);
  const invalid = !!(saved && schedule.data && !isTimeAvailable(schedule.data.mode, schedule.data.days, saved));
  const checked = enabled && schedule.isSuccess && !schedule.isFetching;
  const clearedRevision = variables?.expectedRevision;
  const initialized = useRef<string | undefined>(undefined);
  const method = data?.receiving?.mode;
  useEffect(() => {
    if (
      !checked ||
      !availability ||
      !method ||
      saved ||
      invalid ||
      isPending ||
      error ||
      revision === undefined ||
      initialized.current === method
    )
      return;
    initialized.current = method;
    if (schedulingLater) return;
    const day = availability.days.find((day) => day.available);
    const slot = day?.intervals.find((slot) => slot.available);
    if (day && (availability.mode === "day" || slot))
      mutate({
        expectedRevision: revision,
        time: { date: day.date, slotId: availability.mode === "slots" ? slot?.id : undefined },
      });
  }, [checked, availability, method, saved, invalid, isPending, error, revision, schedulingLater, mutate]);

  useEffect(() => {
    // The cart revision protects a newer choice made while the schedule was being checked.
    if (invalid && method) initialized.current = method;
    if (checked && invalid && !isPending && revision !== undefined && clearedRevision !== revision)
      mutate({ expectedRevision: revision, time: null });
  }, [checked, clearedRevision, invalid, isPending, mutate, revision, method]);

  return {
    schedule,
    time: invalid ? null : saved,
    changed: invalid || (!saved && !!variables),
    schedulingLater,
    needsTime: !schedulingLater && (invalid || !saved),
    checking: schedule.isPending || schedule.isFetching || isPending || (invalid && !error),
    error: error ?? (schedule.isError ? schedule.error : null),
    retry() {
      reset();
      return schedule.refetch();
    },
  };
}
