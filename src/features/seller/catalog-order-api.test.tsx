import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "../../app/query-defaults";
import { useProductOrderCommand } from "./catalog-order-api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("closing a rejected first action clears its intent before selecting different products", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "VALIDATION", message: "No save" } }), { status: 400 }),
    )
    .mockResolvedValueOnce(new Response(JSON.stringify({ revision: 2, applied: ["b"] }), { status: 200 }));
  vi.stubGlobal("fetch", request);
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useProductOrderCommand("test"), { wrapper });
  await act(() => result.current.send({ expectedRevision: 1, action: { kind: "first", ids: ["a"] } }));
  expect(result.current.pending?.action).toEqual({ kind: "first", ids: ["a"] });
  act(() => result.current.clear());
  expect(result.current.pending).toBeUndefined();
  await act(() => result.current.send({ expectedRevision: 1, action: { kind: "first", ids: ["b"] } }));
  expect(JSON.parse(request.mock.calls[1][1].body).action).toEqual({ kind: "first", ids: ["b"] });
  expect(request.mock.calls[0][1].headers["Idempotency-Key"]).not.toBe(
    request.mock.calls[1][1].headers["Idempotency-Key"],
  );
});
