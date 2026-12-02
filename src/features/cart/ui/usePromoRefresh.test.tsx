import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { usePromoRefresh } from "./usePromoRefresh";

it("у программы только живой сигнал и календарная граница, в том числе через 30 дней", () => {
  vi.useFakeTimers();
  try {
    const refetch = vi.fn(),
      duration = 30 * 86_400_000;
    const nextChangeAt = Date.now() + duration;
    const { unmount } = renderHook(() => usePromoRefresh({ nextChangeAt }, refetch, true));
    act(() => window.dispatchEvent(new Event("korzina:pricing")));
    expect(refetch).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(duration - 1));
    expect(refetch).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(251));
    expect(refetch).toHaveBeenCalledTimes(2);
    unmount();
    act(() => window.dispatchEvent(new Event("korzina:pricing")));
    expect(refetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
