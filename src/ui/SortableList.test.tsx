import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { SortableList } from "./SortableList";

afterEach(cleanup);
it("moves once across the loaded boundary under StrictMode and keeps a failed page from becoming the end", async () => {
  const a = { id: "a", name: "A" },
    b = { id: "b", name: "B" },
    c = { id: "c", name: "C" };
  const move = vi.fn();
  const load = vi.fn().mockResolvedValueOnce([a, b, c]).mockRejectedValueOnce(new Error("page"));
  const view = render(
    <StrictMode>
      <SortableList
        items={[a]}
        total={3}
        disabled={false}
        render={(item) => item.name}
        onMove={move}
        onEndReached={load}
      />
    </StrictMode>,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: "Перетащить: A" }), { key: "ArrowDown" });
  await waitFor(() => expect(move).toHaveBeenCalledWith("a", "c", [b, a, c]));
  expect(screen.getByRole("button", { name: "Перетащить: A" }).hasAttribute("disabled")).toBe(false);
  view.rerender(
    <SortableList
      items={[a]}
      total={3}
      disabled={false}
      render={(item) => item.name}
      onMove={move}
      onEndReached={load}
    />,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: "Перетащить: A" }), { key: "ArrowDown" });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(move).toHaveBeenCalledTimes(1);
});
