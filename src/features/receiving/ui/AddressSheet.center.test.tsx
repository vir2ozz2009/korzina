import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Point } from "../../../shared/contracts/receiving";
import type { ReceivingState } from "../api";
import { AddressSheet } from "./AddressSheet";

vi.mock("../../../ui/Sheet", () => ({ Sheet: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../profile", () => ({ useEditAddress: () => ({ isPending: false }) }));
vi.mock("./AddressSearch", () => ({
  AddressSearch: ({ map }: { map: () => void }) => (
    <button type="button" onClick={map}>
      Карта
    </button>
  ),
}));
vi.mock("./AddressMapStep", () => ({
  AddressMapStep: ({ initialCenter }: { initialCenter?: Point }) => (
    <output>{JSON.stringify(initialCenter ?? "world")}</output>
  ),
}));
afterEach(cleanup);
const mapCenter = { lat: 10, lon: 20 },
  pickup = { lat: 30, lon: 40 };
for (const [delivery, point, expected] of [
  [mapCenter, pickup, mapCenter],
  [undefined, pickup, pickup],
  [undefined, undefined, "world"],
] as const) {
  it(`uses delivery center, then pickup, then world: ${JSON.stringify(expected)}`, () => {
    const data: ReceivingState = {
      revision: 0,
      receiving: null,
      addressesRevision: 0,
      time: null,
      receivingUpdatedAt: 0,
      availability: null,
      acceptingOrders: true,
      closedMessage: null,
      unavailable: {},
      banner: null,
      banners: [],
      mapsEnabled: true,
      savedAddresses: [],
      requiredDetails: [],
      delivery: { mode: "text", payee: "shop", mapCenter: delivery },
      pickup: point ? { address: "Учебная точка", hours: "09:00–20:00", point } : null,
    };
    render(<AddressSheet data={data} currency="VND" pending={false} save={async () => {}} close={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Карта" }));
    expect(screen.getByRole("status").textContent).toBe(JSON.stringify(expected));
  });
}
