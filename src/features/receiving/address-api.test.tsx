import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePointName } from "./address-api";

const geocode = vi.hoisted(() => vi.fn());
vi.mock("../../shared/shop-api", () => ({
  shopKey: "test",
  shopApi: { api: { receiving: { geocode: { $post: geocode } } } },
}));
vi.mock("../../shared/shop-session", () => ({ ensureShopSession: async () => {} }));
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});
function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => usePointName({ lat: 10, lon: 20 }), { wrapper });
}
async function tick(ms = 0) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}
for (const code of ["RATE_LIMITED", "GEOCODER_UNAVAILABLE"]) {
  it(`retries ${code} twice with pauses, keeping the address search active`, async () => {
    vi.useFakeTimers();
    geocode.mockImplementation(async () => Response.json({ error: { code } }, { status: 503 }));
    const { result, unmount } = setup();
    await tick();
    expect(geocode).toHaveBeenCalledTimes(1);
    expect(result.current.isFetching).toBe(true);
    expect(result.current.isError).toBe(false);
    await tick(2199);
    expect(geocode).toHaveBeenCalledTimes(1);
    await tick(2);
    expect(geocode).toHaveBeenCalledTimes(2);
    await tick(4401);
    expect(geocode).toHaveBeenCalledTimes(3);
    expect(result.current.isFetching).toBe(false);
    expect(result.current.isError).toBe(true);
    unmount();
  });
}
it("uses a recovered address; neither absence nor permission failures are retried", async () => {
  vi.useFakeTimers();
  geocode.mockResolvedValueOnce(Response.json({ error: { code: "RATE_LIMITED" } }, { status: 429 }));
  geocode.mockResolvedValueOnce(Response.json({ results: [{ address: "Адрес", lat: 10, lon: 20 }] }));
  const recovered = setup();
  await tick(2201);
  expect(recovered.result.current.data?.[0]?.address).toBe("Адрес");
  recovered.unmount();
  for (const code of ["ADDRESS_NOT_FOUND", "FORBIDDEN"]) {
    geocode
      .mockReset()
      .mockResolvedValue(Response.json({ error: { code } }, { status: code === "ADDRESS_NOT_FOUND" ? 404 : 403 }));
    const current = setup();
    await tick(10_000);
    expect(geocode).toHaveBeenCalledTimes(1);
    current.unmount();
  }
});
it("cancels a queued retry when the map is closed", async () => {
  vi.useFakeTimers();
  geocode.mockImplementation(async () => Response.json({ error: { code: "RATE_LIMITED" } }, { status: 429 }));
  const { unmount } = setup();
  await tick();
  unmount();
  await tick(10_000);
  expect(geocode).toHaveBeenCalledTimes(1);
});
