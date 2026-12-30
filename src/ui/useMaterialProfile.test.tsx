import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import * as materialPhoto from "../shared/material-photo";
import { useMaterialProfile } from "./useMaterialProfile";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("сохраняет пропорции внешнего баннера, когда сервер не разрешает чтение пикселей", async () => {
  // Обычный img виден; CORS-загрузка и чтение canvas для того же URL запрещены.
  vi.stubGlobal(
    "Image",
    class {
      crossOrigin: string | null = null;
      naturalWidth = 2048;
      naturalHeight = 878;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => (this.crossOrigin === "anonymous" ? this.onerror?.() : this.onload?.()));
      }
    },
  );
  vi.spyOn(materialPhoto, "materialProfile").mockImplementation(() => {
    throw new DOMException("Canvas is tainted", "SecurityError");
  });
  const { result } = renderHook(() => useMaterialProfile("https://media.example/banner-wide.webp"));
  await waitFor(() => expect(result.current.width).toBe(2048));
  expect(result.current.height).toBe(878);
});
