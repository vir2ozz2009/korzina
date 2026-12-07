import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { advanceBuyerSessionEpoch } from "../../shared/buyer-session-epoch";
import type { ReviewRequest } from "./api";
import { useReviewCommand } from "./command";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
it("О-14: after reload only result metadata is recovered; confirmed outcome never resubmits text", async () => {
  const failed: ReviewRequest = async () => {
    throw new TypeError("network");
  };
  let hook = renderHook(() => useReviewCommand("buyer:1", failed), { wrapper: wrap });
  await act(async () => {
    await hook.result.current.perform({
      action: "save",
      order: 1,
      line: "l",
      stars: 5,
      comment: "private draft",
      expectedVersion: null,
    });
  });
  const saved = Object.values(sessionStorage).join("");
  expect(saved).not.toContain("private draft");
  expect(saved).toContain("expectedVersion");
  hook.unmount();
  const request = vi.fn(async () => ({
    outcome: { action: "save", id: "r1", productId: "p1" },
  })) as unknown as ReviewRequest;
  hook = renderHook(() => useReviewCommand("buyer:1", request), { wrapper: wrap });
  await act(async () => {
    await hook.result.current.perform();
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(vi.mocked(request).mock.calls[0][0]).toBe("/result");
  expect(hook.result.current.pending).toBeUndefined();
});
it("О-12: changed buyer session clears pending metadata and ignores a late result", async () => {
  let complete: (value: unknown) => void = () => {};
  const request = vi.fn(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  ) as unknown as ReviewRequest;
  const hook = renderHook(() => useReviewCommand("buyer:2", request), { wrapper: wrap });
  let running: Promise<boolean> = Promise.resolve(false);
  act(() => {
    running = hook.result.current.perform({ action: "save", order: 2, expectedVersion: null });
  });
  advanceBuyerSessionEpoch();
  await act(async () => {
    complete({ outcome: { action: "save", id: "r1", productId: "p1" } });
    expect(await running).toBe(false);
  });
  expect(Object.keys(sessionStorage).some((k) => k.startsWith("korzina:reviews:buyer:"))).toBe(false);
});
