import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCheckingNotice } from "./useCheckingNotice";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("shows immediately without a snapshot; with a snapshot only after two seconds and resets between requests", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ checking, saved }) => useCheckingNotice(checking, saved), {
    initialProps: { checking: true, saved: false },
  });
  expect(result.current).toBe(true);
  rerender({ checking: true, saved: true });
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(1999));
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(1));
  expect(result.current).toBe(true);
  rerender({ checking: false, saved: true });
  expect(result.current).toBe(false);
  rerender({ checking: true, saved: true });
  expect(result.current).toBe(false);
  act(() => vi.advanceTimersByTime(1000));
  rerender({ checking: false, saved: true });
  act(() => vi.advanceTimersByTime(3000));
  expect(result.current).toBe(false);
});
