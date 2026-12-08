import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  broadcastSession,
  clearBroadcastSession,
  emptyBroadcast,
  prepareBroadcast,
  readBroadcastAttempt,
  writeBroadcastDraft,
} from "../../shared/broadcast-drafts";
import type { BroadcastInput, BroadcastState } from "../../shared/contracts/broadcasts";
import { useComposer } from "./useComposer";

vi.mock("./api", () => ({ readBroadcasts: vi.fn(), sendBroadcast: vi.fn(), broadcastRequest: vi.fn() }));

import { readBroadcasts, sendBroadcast } from "./api";

const state: BroadcastState = { total: 42, active: false, botUrl: "https://t.me/TestBot", rows: [] };
const input: BroadcastInput = { ...emptyBroadcast(), text: "Исходное сообщение" };
function composer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useComposer("test2", "test2:seller"), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
beforeEach(() => {
  clearBroadcastSession();
  broadcastSession("test2:seller");
  writeBroadcastDraft(input);
  vi.mocked(readBroadcasts).mockResolvedValue(state);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  clearBroadcastSession();
});
it("ДО-04: потерянный ответ старта разрешается чтением истории с прежним ключом", async () => {
  vi.mocked(sendBroadcast).mockRejectedValue(new TypeError("Connection closed"));
  vi.mocked(readBroadcasts).mockImplementation(async (_, __, key) => ({
    ...state,
    ...(key && { started: "accepted" }),
  }));
  const { result } = composer();
  await act(() => result.current.run(false));
  expect(sendBroadcast).toHaveBeenCalledTimes(1);
  expect(result.current.input.text).toBe("");
  expect(readBroadcastAttempt()).toBeUndefined();
});
it("ДО-04/07: неизвестный исход сохраняет снимок и ключ между уходом и явным повтором", async () => {
  vi.mocked(sendBroadcast)
    .mockRejectedValueOnce(new TypeError("Connection closed"))
    .mockResolvedValue({ id: "accepted" });
  const first = composer();
  await act(() => first.result.current.run(false));
  const key = vi.mocked(sendBroadcast).mock.calls[0][2];
  expect(first.result.current.uncertain).toBe(true);
  first.unmount();
  const second = composer();
  await act(() => second.result.current.run(false));
  expect(sendBroadcast).toHaveBeenLastCalledWith("test2", input, key, false);
  expect(second.result.current.input.text).toBe("");
});
it("ДО-07: поздний ответ после смены личности не очищает новый черновик", async () => {
  let complete: ((value: { id: string }) => void) | undefined;
  vi.mocked(sendBroadcast).mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const first = composer();
  let pending: Promise<void>;
  act(() => {
    pending = first.result.current.run(false);
  });
  await waitFor(() => expect(first.result.current.busy).toBe(true));
  first.unmount();
  clearBroadcastSession();
  writeBroadcastDraft({ ...input, text: "Новый продавец" });
  const second = composer();
  await act(async () => {
    complete?.({ id: "old" });
    await pending;
  });
  expect(second.result.current.input.text).toBe("Новый продавец");
});

it("ДО-03/07: замена акции переживает повторное монтирование маршрута до решения продавца", () => {
  prepareBroadcast("test2:seller", { ...input, title: "Акция", text: "Условия акции" });
  const first = composer();
  expect(first.result.current.dialog).toBe("replace");
  first.unmount();
  const second = composer();
  expect(second.result.current.dialog).toBe("replace");
  act(() => second.result.current.setDialog(""));
  expect(second.result.current.input.text).toBe(input.text);
});
