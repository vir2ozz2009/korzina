import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PersonalOfferForm } from "./PersonalOfferForm";

vi.mock("./OfferNotification", () => ({ OfferNotification: () => null }));
const submit = vi.fn();
const submitGroup = vi.fn();
vi.mock("../../customer-api", () => ({
  useIssuePersonalOffer: () => ({ mutate: submit, isPending: false }),
  usePersonalOfferCatalog: () => ({ data: { currency: "VND", variants: [], categories: [] }, isError: false }),
}));
vi.mock("../../personal-batch-api", () => ({
  useIssuePersonalBatch: () => ({ mutate: submitGroup, isPending: false }),
  useRetryPersonalBatch: () => ({ isPending: false }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  submit.mockReset();
  submitGroup.mockReset();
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

it("shows method before uses and explains the one-use code restriction", () => {
  render(<PersonalOfferForm store="test2" id="buyer-ref" recipientName="Анна" close={() => {}} />);
  const method = screen.getByRole("button", { name: "Промокод" });
  const goal = screen.getByRole<HTMLButtonElement>("button", { name: "На каждый заказ" });
  expect(method.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(method);
  expect(screen.getByText("Личный промокод действует один раз")).toBeTruthy();
  expect(goal.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  expect(screen.getByText("−10%")).toBeTruthy();
});

it("does not reinterpret a fixed amount as a permanent percentage", () => {
  render(<PersonalOfferForm store="test2" id="buyer-ref" close={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "₫" }));
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("button", { name: "На каждый заказ" }));
  expect(screen.getByLabelText<HTMLInputElement>("Размер скидки").value).toBe("");
  expect(screen.getByText("Скидка на каждый подходящий заказ")).toBeTruthy();
});

it("opens a group basket example for the selected audience", () => {
  render(
    <PersonalOfferForm
      store="test2"
      id="batch"
      batch={{ selection: { type: "ids", ids: ["buyer-ref"] }, total: 1, eligible: 1 }}
      close={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Посмотреть в корзине" }).disabled).toBe(false);
});

it("keeps the chosen end date when the shop date changes while the form is open", () => {
  vi.useFakeTimers({ now: new Date("2026-11-29T16:59:00Z"), toFake: ["Date"] });
  render(<PersonalOfferForm store="test2" id="buyer-ref" timeZone="Asia/Ho_Chi_Minh" close={() => {}} />);
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  expect(screen.getByText(/Действует по 2026-12-05 включительно/)).toBeTruthy();
  vi.setSystemTime(new Date("2026-11-29T17:01:00Z"));
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "11" } });
  expect(screen.getByText(/Действует по 2026-12-05 включительно/)).toBeTruthy();
});

it("confirms the group audience before issuing", () => {
  render(
    <PersonalOfferForm
      store="test2"
      id="batch"
      batch={{ selection: { type: "ids", ids: ["a", "b"] }, total: 2, eligible: 1 }}
      close={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Размер скидки"), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("button", { name: "Выдать скидку" }));
  expect(submitGroup).not.toHaveBeenCalled();
  expect(screen.getByText("Выбрано: 2")).toBeTruthy();
  expect(screen.getByText("Получат предложение: 1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Подтвердить выдачу" }));
  expect(submitGroup).toHaveBeenCalledOnce();
});
