import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Cart } from "../../shared/contracts/cart";
import { authenticateTelegram, clearClientSession } from "../../shared/shop-session";
import { useCashbackBalance, useCashbackCart } from "./api";

const transport = vi.hoisted(() => ({ post: vi.fn(), balance: vi.fn(), guest: vi.fn(), telegram: vi.fn() }));
vi.mock("../../app/bootstrap", () => ({ bootstrap: { features: { cashback: true } } }));
vi.mock("../../shared/shop-api", () => ({
  shopKey: "identity-test",
  commandHeaders: (key: string) => ({ "Idempotency-Key": key }),
  shopApi: {
    api: {
      cart: { $post: transport.post },
      cashback: { $get: transport.balance },
      auth: { guest: { $post: transport.guest }, telegram: { $post: transport.telegram } },
    },
  },
}));

afterEach(() => {
  cleanup();
  clearClientSession();
  vi.clearAllMocks();
});
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const root = ["shop", "identity-test"];
const cartKey = [...root, "cart"];
const empty: Cart = { revision: 0, currency: "RUB", lines: [], count: 0, totalMinor: 0, adjustments: [] };
const privateCart: Cart = {
  ...empty,
  revision: 10,
  cashback: {
    status: "active",
    programRevision: 1,
    accountRevision: 1,
    rateBps: 500,
    limitBps: 2000,
    availableMinor: 35000,
    reservedMinor: 0,
    eligibleMinor: 100000,
    maximumMinor: 20000,
    spendMinor: 20000,
    earnMinor: 0,
    requestedMinor: 20000,
    withoutDiscounts: false,
    needsConfirmation: false,
    units: [],
  },
};
function setup() {
  clearClientSession();
  transport.guest.mockResolvedValue(Response.json({ kind: "telegram" }));
  transport.telegram.mockResolvedValue(Response.json({ kind: "telegram" }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

it.each([
  { outcome: "success", change: "logout" },
  { outcome: "conflict", change: "logout" },
  { outcome: "success", change: "login" },
  { outcome: "conflict", change: "login" },
])("discards a delayed private cart $outcome after $change changes identity", async ({ outcome, change }) => {
  const { client, wrapper } = setup();
  const reply = deferred<Response>();
  transport.post.mockReturnValue(reply.promise);
  const hook = renderHook(useCashbackCart, { wrapper });
  let finished: Promise<unknown> = Promise.resolve();
  act(() => {
    finished = hook.result.current
      .mutateAsync({
        input: { cashback: { mode: "spend", amountMinor: 20000, withoutDiscounts: false }, expectedRevision: 1 },
        key: "old-account",
      })
      .catch((error) => error);
  });
  await waitFor(() => expect(transport.post).toHaveBeenCalledOnce());
  hook.unmount();
  if (change === "logout") clearClientSession();
  else await authenticateTelegram("new-account");
  await client.cancelQueries({ queryKey: root });
  client.removeQueries({ queryKey: root });
  client.setQueryData(cartKey, empty);
  await act(async () => {
    reply.resolve(
      outcome === "success"
        ? Response.json(privateCart)
        : Response.json(
            { error: { code: "VERSION_CONFLICT", message: "Условия изменились", details: { cart: privateCart } } },
            { status: 409 },
          ),
    );
    await finished;
  });
  expect(client.getQueryData(cartKey)).toEqual(empty);
  client.clear();
});

it("does not send a previous buyer's command when identity changes while the session is being prepared", async () => {
  const { client, wrapper } = setup();
  const guest = deferred<Response>();
  transport.guest.mockReturnValue(guest.promise);
  const hook = renderHook(useCashbackCart, { wrapper });
  let finished: Promise<unknown> = Promise.resolve();
  act(() => {
    finished = hook.result.current
      .mutateAsync({
        input: { cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false }, expectedRevision: 1 },
        key: "old-account",
      })
      .catch((error) => error);
  });
  await waitFor(() => expect(transport.guest).toHaveBeenCalledOnce());
  clearClientSession();
  await act(async () => {
    guest.resolve(Response.json({ kind: "telegram" }));
    await finished;
  });
  expect(transport.post).not.toHaveBeenCalled();
  client.clear();
});

it("discards private conflict details if identity changes while an error body is still arriving", async () => {
  const { client, wrapper } = setup();
  const body = deferred<unknown>();
  const response = new Response(null, { status: 409 });
  const json = vi.spyOn(response, "json").mockReturnValue(body.promise);
  transport.post.mockResolvedValue(response);
  const hook = renderHook(useCashbackCart, { wrapper });
  let finished: Promise<unknown> = Promise.resolve();
  act(() => {
    finished = hook.result.current
      .mutateAsync({
        input: { cashback: { mode: "spend", amountMinor: null, withoutDiscounts: false }, expectedRevision: 1 },
        key: "old-account",
      })
      .catch((error) => error);
  });
  await waitFor(() => expect(json).toHaveBeenCalledOnce());
  clearClientSession();
  client.setQueryData(cartKey, empty);
  let failure: unknown;
  await act(async () => {
    body.resolve({
      error: { code: "VERSION_CONFLICT", message: "Условия изменились", details: { cart: privateCart } },
    });
    failure = await finished;
  });
  expect(failure).toMatchObject({ code: "UNAUTHORIZED", details: undefined });
  expect(client.getQueryData(cartKey)).toEqual(empty);
  client.clear();
});

it("does not restore a cancelled private balance read after the session cache is removed", async () => {
  const { client, wrapper } = setup();
  const reply = deferred<Response>();
  transport.balance.mockReturnValue(reply.promise);
  const hook = renderHook(() => useCashbackBalance(true), { wrapper });
  await waitFor(() => expect(transport.balance).toHaveBeenCalledOnce());
  const signal: AbortSignal = transport.balance.mock.calls[0][1].init.signal;
  hook.unmount();
  clearClientSession();
  await client.cancelQueries({ queryKey: root });
  client.removeQueries({ queryKey: root });
  expect(signal.aborted).toBe(true);
  await act(async () => {
    reply.resolve(
      Response.json({
        account: { currency: "RUB", availableMinor: 35000, reservedMinor: 0, correctionMinor: 0, revision: 1 },
        program: { revision: 1, status: "active", draft: null, published: { rateBps: 500, limitBps: 2000 } },
        history: [],
        cursor: null,
      }),
    );
    await reply.promise;
  });
  expect(client.getQueryData([...root, "cashback"])).toBeUndefined();
  client.clear();
});
