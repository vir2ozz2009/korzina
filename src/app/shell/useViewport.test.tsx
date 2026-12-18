import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useViewport } from "./useViewport";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("partial Telegram host stays usable; focus alone keeps navigation, keyboard resize hides it", () => {
  vi.stubGlobal("Telegram", { WebApp: {} });
  vi.stubGlobal("innerHeight", 844);
  const viewport = Object.assign(new EventTarget(), { height: 844, scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  const { result } = renderHook(useViewport);
  const field = document.createElement("input");
  document.body.appendChild(field);
  act(() => field.focus());
  expect(result.current).toBe(false);
  act(() => {
    viewport.height = 450;
    viewport.dispatchEvent(new Event("resize"));
  });
  expect(result.current).toBe(true);
  act(() => {
    viewport.height = 844;
    viewport.dispatchEvent(new Event("resize"));
  });
  expect(result.current).toBe(false);
  field.remove();
});
