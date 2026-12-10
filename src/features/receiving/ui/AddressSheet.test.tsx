import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReceivingState } from "../api";
import { AddressSheet } from "./AddressSheet";

const editAddress = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../../profile", () => ({ useEditAddress: () => ({ mutateAsync: editAddress, isPending: false }) }));
vi.mock("../address-api", () => ({
  useAddressSuggestions: () => ({ searching: false, query: { isError: true, data: [] } }),
}));
afterEach(() => {
  cleanup();
  editAddress.mockClear();
});
const data: ReceivingState = {
  revision: 1,
  receiving: null,
  savedAddresses: [],
  addressesRevision: 0,
  time: null,
  receivingUpdatedAt: 0,
  delivery: { mode: "text", payee: "shop" },
  pickup: null,
  requiredDetails: ["apartment"],
  availability: null,
  acceptingOrders: true,
  closedMessage: null,
  unavailable: {},
  banner: null,
  banners: [],
  mapsEnabled: false,
};
it("П-10/13: arbitrary text leads to details and saves unchanged without geocoder or coordinates", async () => {
  const save = vi.fn(async () => {});
  render(<AddressSheet data={data} currency="VND" save={save} pending={false} close={() => {}} />);
  fireEvent.change(await screen.findByRole("searchbox", { name: "Улица, дом, город" }), {
    target: { value: "Дом у большой сосны" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить как написано" }));
  const details = screen.getByRole("dialog", { name: "Детали адреса" });
  expect(within(details).getByRole("button", { name: "Сохранить" }).hasAttribute("disabled")).toBe(true);
  fireEvent.change(within(details).getByRole("textbox", { name: "Квартира *" }), { target: { value: "4" } });
  fireEvent.change(within(details).getByRole("textbox", { name: "Комментарий курьеру" }), {
    target: { value: "Позвоните" },
  });
  fireEvent.click(within(details).getByRole("button", { name: "Сохранить" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      mode: "delivery",
      address: "Дом у большой сосны",
      apartment: "4",
      comment: "Позвоните",
    }),
  );
  expect(screen.queryByText("Указать на карте")).toBeNull();
});
it("П-12: saved row selects once; pencil edits own ID/revision and preserves details/comment", async () => {
  const saved = {
    id: "own",
    title: "Дом",
    mode: "delivery" as const,
    address: "Улица Морская, 25",
    apartment: "18",
    comment: "Не звонить",
  };
  const save = vi.fn(async () => {});
  render(
    <AddressSheet
      data={{ ...data, savedAddresses: [saved] }}
      currency="VND"
      save={save}
      pending={false}
      close={() => {}}
    />,
  );
  fireEvent.click(await screen.findByRole("button", { name: saved.address }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(saved));
  fireEvent.click(screen.getByRole("button", { name: `Изменить ${saved.address}` }));
  fireEvent.change(screen.getByRole("textbox", { name: "Квартира *" }), { target: { value: "19" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() =>
    expect(editAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          id: "own",
          revision: 0,
          receiving: expect.objectContaining({ apartment: "19", comment: "Не звонить" }),
        }),
      }),
    ),
  );
});
