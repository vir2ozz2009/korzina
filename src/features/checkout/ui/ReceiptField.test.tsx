import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReceiptField } from "./ReceiptField";

afterEach(cleanup);
it("BUG-041: reload waits for the current quote before confirming a stored file or accepting replacement", () => {
  const receipt = {
    draft: { name: "saved.pdf", bound: true, expiresAt: Date.now() + 60000 },
    attach: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    complete: vi.fn(),
    error: "",
    pending: false,
  };
  const props = { receipt, methodId: "bank-one" };
  const view = render(<ReceiptField {...props} quoteRevision="" locked />);
  expect(screen.queryByText("saved.pdf")).toBeNull();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Заменить чек" }).disabled).toBe(true);
  const file = new File(["fixture"], "new.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Чек"), { target: { files: [file] } });
  expect(receipt.attach).not.toHaveBeenCalled();
  view.rerender(<ReceiptField {...props} quoteRevision="current-quote" locked={false} />);
  expect(screen.getByText("saved.pdf")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Чек"), { target: { files: [file] } });
  expect(receipt.attach).toHaveBeenCalledExactlyOnceWith("current-quote", file, undefined, "bank-one");
  view.rerender(<ReceiptField {...props} quoteRevision="current-quote" locked />);
  fireEvent.change(screen.getByLabelText("Чек"), { target: { files: [file] } });
  expect(receipt.attach).toHaveBeenCalledTimes(1);
});
