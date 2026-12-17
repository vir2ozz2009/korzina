import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMapLocation } from "./useMapLocation";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function nativeLocation() {
  const getCurrentPosition = vi.fn<Geolocation["getCurrentPosition"]>();
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
  return getCurrentPosition;
}
it("manual selection cancels an outstanding location and ignores its late result", () => {
  const native = nativeLocation(),
    select = vi.fn();
  const { result, unmount } = renderHook(() => useMapLocation({ lat: 10, lon: 20 }, select, false));
  act(() => {
    result.current.locate();
    result.current.locate();
  });
  expect(native).toHaveBeenCalledTimes(1);
  act(() => result.current.pick({ lat: 30, lon: 40 }));
  act(() => native.mock.calls[0][0]({ coords: { latitude: 50, longitude: 60 } } as GeolocationPosition));
  expect(select.mock.calls).toEqual([[{ lat: 30, lon: 40 }]]);
  expect(result.current.locating).toBe(false);
  unmount();
});
it("bounds a silent native request to 15 seconds; retry and unmount ignore obsolete callbacks", () => {
  vi.useFakeTimers();
  const native = nativeLocation(),
    select = vi.fn();
  const { result, unmount } = renderHook(() => useMapLocation(undefined, select, false));
  expect(native).not.toHaveBeenCalled();
  act(() => result.current.locate());
  act(() => vi.advanceTimersByTime(15_000));
  expect(result.current.locationError).toBe("Не успели определить геопозицию.");
  expect(result.current.locating).toBe(false);
  act(() => result.current.locate());
  act(() => native.mock.calls[0][0]({ coords: { latitude: 50, longitude: 60 } } as GeolocationPosition));
  expect(select).not.toHaveBeenCalled();
  unmount();
  native.mock.calls[1][0]({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition);
  expect(select).not.toHaveBeenCalled();
});

it("keeps the configured center after denied location; choosing a point moves the center", () => {
  const native = nativeLocation(),
    select = vi.fn();
  const initial = { lat: 10, lon: 20 };
  const { result } = renderHook(() => useMapLocation(initial, select, false));
  expect(result.current.center).toEqual(initial);
  act(() => result.current.locate());
  act(() => native.mock.calls[0][1]?.({ code: 1 } as GeolocationPositionError));
  expect(result.current.center).toEqual(initial);
  act(() => result.current.pick({ lat: 30, lon: 40 }));
  expect(result.current.center).toEqual({ lat: 30, lon: 40 });
});
