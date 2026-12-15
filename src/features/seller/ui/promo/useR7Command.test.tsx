import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { promoRequest } from "./api";
import { promoAttempt, storeR7Attempt } from "./r7-attempt";
import { programRequest } from "./r7-data";
import { useR7Command } from "./useR7Command";

vi.mock("@tanstack/react-router", () => ({ useBlocker: vi.fn() }));
vi.mock("../../../regular-orders", () => ({ useSaveRegular: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("../../../referrals", () => ({ saveProgram: vi.fn(), programResult: vi.fn() }));
vi.mock("./api", () => ({ promoRequest: vi.fn() }));
vi.mock("./r7-data", () => ({ programRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  storeR7Attempt("a:owner");
  vi.resetAllMocks();
});
it("keeps the exact uncertain command and key across remount, and clears recovery only after confirmed success", async () => {
  const request = vi
    .mocked(programRequest)
    .mockRejectedValueOnce(new TypeError("lost reply"))
    .mockResolvedValueOnce({ revision: 2, status: "active" });
  const client = new QueryClient(),
    wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  const body = { action: "resume", expectedRevision: 1 };
  let hook = renderHook(() => useR7Command("a", "owner"), { wrapper });
  await act(async () => {
    await hook.result.current.run({ path: "", program: "cashback", body });
  });
  expect(hook.result.current.uncertain).toBe(true);
  const key = request.mock.calls[0][3];
  expect(key).toBeTruthy();
  hook.unmount();
  hook = renderHook(() => useR7Command("a", "owner"), { wrapper });
  expect(hook.result.current.uncertain).toBe(true);
  await act(async () => {
    await hook.result.current.retry();
  });
  expect(request.mock.calls[1].slice(0, 4)).toEqual(["a", "cashback", body, key]);
  expect(hook.result.current.uncertain).toBe(false);
  expect(sessionStorage.getItem("korzina:promo-command:a:owner")).toBeNull();
  client.clear();
});

it("recovers a lost creation reply after reload with the frozen body and key, without accepting a changed draft", async () => {
  const body = { action: "publish", revision: 0, terms: { name: "First", kind: "automatic" } };
  const stored = promoAttempt("a:owner", "", body);
  expect(promoAttempt("a:owner", "", { ...body, revision: 2 })).toEqual(stored);
  const request = vi.mocked(promoRequest).mockResolvedValue({ id: "one", revision: 1 });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useR7Command("a", "owner"), { wrapper });
  expect(hook.result.current.uncertain).toBe(true);
  await act(async () => {
    await hook.result.current.retry();
  });
  expect(request).toHaveBeenCalledWith("a", "", {}, { body, key: stored.key });
  expect(hook.result.current.uncertain).toBe(false);
  expect(sessionStorage.getItem("korzina:promo-command:a:owner")).toBeNull();
  client.clear();
});
