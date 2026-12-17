import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Point } from "../../../shared/contracts/receiving";
import { AddressMapStep } from "./AddressMapStep";

const name = vi.hoisted(() => ({ data: undefined, isFetching: false, isPending: true }));
vi.mock("../address-api", () => ({
  usePointName: () => name,
  usePointDelivery: () => ({ data: { mode: "delivery", available: true, feeMinor: 0, tariff: "free" } }),
}));
vi.mock("../../../ui/AddressMap", () => ({
  AddressMap: ({ center }: { center?: Point }) => (
    <section aria-label="Карта доставки">{JSON.stringify(center ?? "world")}</section>
  ),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  name.isFetching = false;
});
const props = {
  address: "",
  useTypedAddress: false,
  locateOnOpen: false,
  setPoint: vi.fn(),
  rememberOutside: vi.fn(),
  currency: "VND",
  pending: false,
  save: vi.fn(),
  enterAddress: vi.fn(),
};
it("shows the world map even without a point, map center or geolocation permission", async () => {
  vi.stubGlobal("navigator", {});
  await act(async () => {
    render(<AddressMapStep {...props} />);
  });
  expect(screen.getByLabelText("Карта доставки").textContent).toBe('"world"');
  fireEvent.click(screen.getByRole("button", { name: "Определить мою позицию" }));
  expect(screen.getByLabelText("Карта доставки")).toBeTruthy();
  expect(screen.getByText(/Геопозиция недоступна/)).toBeTruthy();
});
it("prefers the selected point over the configured center and leaves location available", async () => {
  const point = { lat: 10, lon: 20 };
  await act(async () => {
    render(<AddressMapStep {...props} point={point} initialCenter={{ lat: 30, lon: 40 }} />);
  });
  expect(screen.getByLabelText("Карта доставки").textContent).toBe(JSON.stringify(point));
  expect(screen.getByRole("button", { name: "Определить мою позицию" })).toBeTruthy();
});
it("shows the address search while a retry is pending instead of asking for manual text", async () => {
  name.isFetching = true;
  name.isPending = false;
  await act(async () => {
    render(<AddressMapStep {...props} point={{ lat: 10, lon: 20 }} />);
  });
  expect(screen.getByText("Ищем адрес по точке…")).toBeTruthy();
  expect(screen.queryByLabelText("Адрес для курьера")).toBeNull();
});
