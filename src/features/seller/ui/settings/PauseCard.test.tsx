import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { PauseData } from "../../settings-api";
import { useReceivingPause } from "./PauseCard";

vi.mock("../../../../app/shell/ToastProvider", () => ({ useToast: () => vi.fn() }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("SH-10: две точки и двойное нажатие имеют один pending; неизвестный исход сохраняет payload/key", async () => {
  const data: PauseData = {
    revision: 3,
    canWrite: true,
    adminPaused: false,
    timeZone: "UTC",
    methods: [
      { method: "delivery", pause: { term: "manual", startedAt: 1, until: null, showBanner: false, message: "" } },
    ],
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(["seller-settings", "one", "receiving/pause", "account"], data);
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const requests: RequestInit[] = [];
  let reject!: () => void;
  vi.stubGlobal("fetch", (_url: unknown, init: RequestInit) => {
    requests.push(init);
    return new Promise((_resolve, fail) => {
      reject = () => fail(new TypeError("lost response"));
    });
  });
  const { result } = renderHook(() => useReceivingPause("one", true, "account"), { wrapper });
  act(() => {
    result.current.resume("delivery");
    result.current.resume("delivery");
  });
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(result.current.save.isPending).toBe(true);
  await act(async () => reject());
  await waitFor(() => expect(result.current.save.isError).toBe(true));
  act(() => result.current.resume("delivery"));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].headers).toEqual(requests[0].headers);
  expect(requests[1].body).toBe(requests[0].body);
  await act(async () => reject());
});
