import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalOfferForm } from "./PersonalOfferForm";

const submit = vi.fn();
vi.mock("../../customer-api", () => ({
  useIssuePersonalOffer: () => ({ mutate: submit, isPending: false }),
  usePersonalOfferCatalog: () => ({ data: { currency: "VND", variants: [], categories: [] }, isError: false }),
}));
vi.mock("../../personal-batch-api", () => ({
  useIssuePersonalBatch: () => ({ isPending: false }),
  useRetryPersonalBatch: () => ({ isPending: false }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  submit.mockReset();
});
it("issues one automatic discount for seven calendar days after an explicit amount", async () => {
  vi.useFakeTimers({ now: new Date("2026-11-29T04:00:00Z"), toFake: ["Date"] });
  render(<PersonalOfferForm store="test2" id="buyer-ref" timeZone="Asia/Ho_Chi_Minh" close={() => {}} />);
  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Выдать скидку" });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  fireEvent.click(button);
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(submit.mock.calls[0][0].input).toMatchObject({
    recipientId: "buyer-ref",
    goal: "next",
    kind: "automatic",
    discount: { type: "percent", value: 1000 },
    scope: { type: "all" },
    minimumMinor: 0,
    throughDate: "2026-12-05",
  });
});

it("shows method before goal and explains the one-use code restriction", () => {
  render(<PersonalOfferForm store="test2" id="buyer-ref" recipientName="Анна" close={() => {}} />);
  const method = screen.getByLabelText("Способ");
  const goal = screen.getByLabelText("Цель");
  expect(method.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.change(method, { target: { value: "code" } });
  expect(screen.getByText("Личный промокод действует один раз")).toBeTruthy();
  expect(screen.getByRole<HTMLOptionElement>("option", { name: "На каждый заказ" }).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  expect(screen.getByText("−10%")).toBeTruthy();
  expect(screen.getByText("Как применяется")).toBeTruthy();
});

it("does not reinterpret a fixed amount as a permanent percentage", () => {
  render(<PersonalOfferForm store="test2" id="buyer-ref" close={() => {}} />);
  fireEvent.change(screen.getByLabelText("Вид скидки"), { target: { value: "fixed" } });
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("Цель"), { target: { value: "permanent" } });
  expect(screen.getByLabelText<HTMLInputElement>("Размер скидки").value).toBe("");
  expect(screen.getByText("Скидка на каждый подходящий заказ")).toBeTruthy();
});
