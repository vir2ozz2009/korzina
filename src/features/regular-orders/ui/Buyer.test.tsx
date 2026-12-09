import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { RegularState } from "../../../shared/contracts/regular-orders";
import { RegularCart } from "./Buyer";

const { state } = vi.hoisted(() => ({ state: { current: undefined as RegularState | undefined } }));
vi.mock("../api", () => ({
  useRegular: () => ({ data: state.current }),
  useRegularCommand: () => ({ isPending: false }),
}));
afterEach(cleanup);
it("BUG-001: saved subscription does not select the current cart; only its explicit selection checks the box", () => {
  state.current = {
    program: { active: true, rateBps: 500, version: 1 },
    telegram: true,
    promotions: true,
    enabled: true,
    period: 14,
    version: 1,
    cartRevision: 1,
    selection: null,
    offer: null,
  };
  const view = render(<RegularCart revision={1} disabled={false} />);
  expect(screen.getByRole("checkbox", { name: /Сделать заказ регулярным/ })).toHaveProperty("checked", false);
  state.current = { ...state.current, selection: { period: 7, expectedVersion: 1, programVersion: 1 } };
  view.rerender(<RegularCart revision={2} disabled={false} />);
  expect(screen.getByRole("checkbox", { name: /Регулярный заказ · каждые 7 дней/ })).toHaveProperty("checked", true);
});
