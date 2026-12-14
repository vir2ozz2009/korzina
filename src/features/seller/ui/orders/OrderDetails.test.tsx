import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { SellerOrder } from "../../../../shared/contracts/seller-order";
import { OrderDetails } from "./OrderDetails";
import { OrderStageSheet } from "./OrderStageSheet";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: () => "/seller/orders/18?store=training",
}));
vi.mock("../../../../ui/Sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
afterEach(cleanup);

const cancelled: SellerOrder = {
  number: 18,
  revision: 2,
  createdAt: 0,
  customerId: "",
  customerName: "Учебный покупатель",
  stage: "cancelled",
  paymentStatus: "unpaid",
  payment: "cash",
  currency: "VND",
  itemsMinor: 80000,
  totalMinor: 80000,
  deliveryMinor: 0,
  receiving: { mode: "pickup" },
  fulfillment: { available: true, mode: "pickup", pickup: { address: "Учебный магазин", hours: "09:00–20:00" } },
  time: null,
  phone: null,
  telegramLinked: false,
  timeZone: "UTC",
  packed: [],
  handedOff: false,
  readyForPickup: false,
  deliveryAssigned: false,
  events: [],
  receipts: [],
  lines: [],
  permissions: { assembly: true, payments: true },
  balance: { paidMinor: 0, outstandingMinor: 0, debtMinor: 0, refundMinor: 0 },
  cashback: {
    programRevision: 1,
    rateBps: 500,
    limitBps: 2000,
    mode: "spend",
    spendMinor: 20000,
    earnMinor: 0,
    reservedMinor: 0,
    spentMinor: 0,
    restoredMinor: 20000,
    units: [],
  },
};

const notice = "Оплата не получена — возврата денег нет";
function show(order: SellerOrder) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrderDetails order={order} store="training" pending={false} action={() => {}} composition={null} />
    </QueryClientProvider>,
  );
}

it("explains the unpaid cancellation separately from the released cashback reserve", () => {
  show(cancelled);
  expect(screen.getByText(notice)).toBeTruthy();
  expect(screen.getByText("Резерв кэшбэка освобождён")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Вернул" })).toBeNull();
});

it("keeps the money refund for a paid cancellation", () => {
  show({
    ...cancelled,
    paymentStatus: "confirmed",
    balance: { ...cancelled.balance, paidMinor: 80000, refundMinor: 80000 },
  });
  expect(screen.queryByText(notice)).toBeNull();
  expect(screen.getAllByText("Вернуть 80 000 ₫").length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Вернул" })).toBeTruthy();
});

it.each(["placed", "completed"] as const)("does not describe an unpaid %s order as a cancellation", (stage) => {
  show({ ...cancelled, stage });
  expect(screen.queryByText(notice)).toBeNull();
});

it("does not declare an unreviewed transfer unpaid", () => {
  show({ ...cancelled, payment: "transfer", paymentStatus: "pending_review" });
  expect(screen.queryByText(notice)).toBeNull();
});

it("keeps a fully bonus-paid order distinct from an unpaid money order", () => {
  show({ ...cancelled, totalMinor: 0, itemsMinor: 0 });
  expect(screen.getByRole("heading", { name: "Оплата не требуется" })).toBeTruthy();
  expect(screen.queryByText(notice)).toBeNull();
});

it("keeps payment information hidden without payments permission", () => {
  show({ ...cancelled, permissions: { assembly: true, payments: false } });
  expect(screen.queryByText(notice)).toBeNull();
  expect(screen.queryByRole("button", { name: "Записать оплату" })).toBeNull();
});

it.each([true, false])("respects payments=%s when explaining the cancellation before confirmation", (payments) => {
  render(
    <OrderStageSheet
      order={{ ...cancelled, stage: "placed", permissions: { assembly: true, payments } }}
      action="cancel"
      pending={false}
      close={() => {}}
      submit={() => {}}
    />,
  );
  expect(screen.queryByText(notice) !== null).toBe(payments);
});

it("does not rule out a money refund while the top-up proof is awaiting review", () => {
  render(
    <OrderStageSheet
      order={{
        ...cancelled,
        stage: "completed",
        topUp: { id: "top-up-18", status: "pending_review" },
        balance: { ...cancelled.balance, outstandingMinor: 80000, debtMinor: 80000 },
      }}
      action="cancel"
      pending={false}
      close={() => {}}
      submit={() => {}}
    />,
  );
  expect(screen.queryByText(notice)).toBeNull();
});
