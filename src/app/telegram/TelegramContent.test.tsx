import { act, cleanup, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { loadTelegram } from "./adapter";
import { TelegramContent } from "./TelegramContent";

const state = vi.hoisted(() => ({ path: "/seller/products" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: unknown) => unknown }) =>
    select({ location: { pathname: state.path, search: {} }, matches: [] }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("../../shared/shop-api", () => ({ shopKey: "test2" }));
vi.mock("../../shared/shop-session", () => ({ authenticateTelegram: vi.fn() }));
vi.mock("../shell/useBack", () => ({ useBack: () => vi.fn() }));
vi.mock("./adapter", async (original) => ({
  ...(await original<typeof import("./adapter")>()),
  loadTelegram: vi.fn(),
  connectTelegram: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.path = "/seller/products";
});

function telegram(swipes = true) {
  return {
    initData: "",
    viewportHeight: 844,
    isExpanded: true,
    colorScheme: "light" as const,
    ready: vi.fn(),
    expand: vi.fn(),
    setHeaderColor: vi.fn(),
    setBackgroundColor: vi.fn(),
    onEvent: vi.fn(),
    offEvent: vi.fn(),
    BackButton: { show: vi.fn(), hide: vi.fn(), onClick: vi.fn(), offClick: vi.fn() },
    isVerticalSwipesEnabled: swipes,
    disableVerticalSwipes: vi.fn(),
    enableVerticalSwipes: vi.fn(),
  };
}

it("blocks native collapse only in product order, restores on exit/unmount and handles a late SDK", async () => {
  const app = telegram();
  let ready = (_app: typeof app) => {};
  vi.mocked(loadTelegram).mockReturnValue(
    new Promise((resolve) => {
      ready = resolve;
    }),
  );
  const content = () => (
    <StrictMode>
      <TelegramContent />
    </StrictMode>
  );
  const view = render(content());
  state.path = "/seller/product-order";
  view.rerender(content());
  expect(app.disableVerticalSwipes).not.toHaveBeenCalled();
  ready(app);
  await waitFor(() => expect(app.disableVerticalSwipes).toHaveBeenCalledTimes(1));
  state.path = "/seller/products";
  view.rerender(content());
  expect(app.enableVerticalSwipes).toHaveBeenCalledTimes(1);
  state.path = "/seller/product-order";
  view.rerender(content());
  expect(app.disableVerticalSwipes).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(app.enableVerticalSwipes).toHaveBeenCalledTimes(2);
});

it.each(["already disabled", "unsupported", "browser"])("preserves %s swipe behaviour", async (kind) => {
  const app = telegram(kind !== "already disabled");
  vi.mocked(loadTelegram).mockResolvedValue(
    kind === "browser"
      ? undefined
      : kind === "unsupported"
        ? {
            ...app,
            disableVerticalSwipes: undefined,
            enableVerticalSwipes: undefined,
          }
        : app,
  );
  state.path = "/seller/product-order";
  const view = render(<TelegramContent />);
  await act(async () => {});
  expect(loadTelegram).toHaveBeenCalled();
  view.unmount();
  expect(app.disableVerticalSwipes).not.toHaveBeenCalled();
  expect(app.enableVerticalSwipes).not.toHaveBeenCalled();
});
