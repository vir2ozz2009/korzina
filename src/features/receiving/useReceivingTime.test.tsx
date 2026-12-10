import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReceivingState } from "./api";
import { useReceivingTime } from "./useReceivingTime";

const mocked = vi.hoisted(() => ({
  mutate: vi.fn(),
  refetch: vi.fn(),
  availability: {
    mode: "slots",
    days: [{ date: "2026-12-10", available: true, intervals: [{ id: "16:00-18:00", available: true }] }],
  },
}));
vi.mock("./api", () => ({
  useAvailability: () => ({
    data: mocked.availability,
    isSuccess: true,
    isFetching: false,
    isPending: false,
    isError: false,
    refetch: mocked.refetch,
  }),
  useSaveTime: () => ({ mutate: mocked.mutate, isPending: false, reset: vi.fn() }),
}));
afterEach(() => {
  cleanup();
  mocked.mutate.mockClear();
  mocked.refetch.mockClear();
});
const data = { revision: 1, receiving: { mode: "pickup" }, time: null } as ReceivingState;
it("П-17: selects nearest only once, even before the saved selection arrives", () => {
  const view = renderHook(({ revision }) => useReceivingTime({ ...data, revision }), { initialProps: { revision: 1 } });
  expect(mocked.mutate).toHaveBeenCalledWith({
    expectedRevision: 1,
    time: { date: "2026-12-10", slotId: "16:00-18:00" },
  });
  view.rerender({ revision: 2 });
  expect(mocked.mutate).toHaveBeenCalledTimes(1);
});
it("BUG-023 / П-18/19: midnight invalidates once, offers explicit choice, never loops fetching or replaces time", () => {
  const selected = { date: "2026-12-09", slotId: "16:00-18:00" };
  const view = renderHook(() => useReceivingTime({ ...data, time: selected }));
  expect(mocked.mutate).toHaveBeenCalledOnce();
  expect(mocked.mutate).toHaveBeenCalledWith({ expectedRevision: 1, time: null });
  view.rerender();
  expect(mocked.mutate).toHaveBeenCalledOnce();
  expect(mocked.refetch).not.toHaveBeenCalled();
  expect(view.result.current).toMatchObject({ changed: true, needsTime: true, time: null });
});
it("П-17: keeps an available saved choice", () => {
  renderHook(() => useReceivingTime({ ...data, time: { date: "2026-12-10", slotId: "16:00-18:00" } }));
  expect(mocked.mutate).not.toHaveBeenCalled();
});

it("does not select against a cached receiving revision while its fresh read is pending", () => {
  const { rerender } = renderHook(({ enabled }) => useReceivingTime(data, enabled), {
    initialProps: { enabled: false },
  });
  expect(mocked.mutate).not.toHaveBeenCalled();
  rerender({ enabled: true });
  expect(mocked.mutate).toHaveBeenCalledTimes(1);
});

it("П-17: a full horizon requires time and never invents agreement after the order", () => {
  const previous = mocked.availability;
  mocked.availability = { mode: "slots", days: [] };
  try {
    const view = renderHook(() => useReceivingTime(data));
    expect(view.result.current).toMatchObject({ schedulingLater: false, needsTime: true });
    expect(mocked.mutate).not.toHaveBeenCalled();
  } finally {
    mocked.availability = previous;
  }
});
