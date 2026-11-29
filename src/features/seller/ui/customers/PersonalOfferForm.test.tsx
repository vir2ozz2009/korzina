import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
