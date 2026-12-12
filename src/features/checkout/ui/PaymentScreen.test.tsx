import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import type { QuoteResponse } from "../../../shared/contracts/checkout";
import { filledCart, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("../../media", () => ({
  useUpload: () => ({ mutateAsync: upload }),
  changeMediaState: vi.fn().mockResolvedValue(undefined),
}));
beforeAll(() => preloadStorefrontRoutes("/checkout/payment"));
const payment = (requiresReceipt: boolean) => ({
  minimumMinor: 0,
  methods: ["cash", "transfer"] as ("cash" | "transfer")[],
  options: [
    { id: "cash", template: "cash" as const, name: "Наличные", enabled: true, requiresReceipt: false },
    { id: "bank-one", template: "card" as const, name: "Перевод", enabled: true, requiresReceipt },
  ],
});
const quote = (requiresReceipt: boolean, totalMinor = 45000): QuoteResponse => ({
  revision: filledCart.revision,
  lines: filledCart.lines.map((line) => ({ ...line, totalMinor: line.priceMinor * line.quantity })),
  currency: "VND",
  itemsMinor: totalMinor,
  totalMinor,
  deliveryMinor: 0,
  receiving: { mode: "pickup" },
  fulfillment: { mode: "pickup", available: true, pickup: { address: "Магазин", hours: "" } },
  time: null,
  phone: null,
  telegramLinked: true,
  paymentSettings: payment(requiresReceipt),
  quoteRevision: "00000000-0000-4000-8000-000000000041",
  expiresAt: Date.now() + 60000,
});

it.each([true, false])(
  "BUG-041/IMP-082: transfer action before quote, upload failure/retry, replacement and return (required=%s)",
  async (required) => {
    let release!: (value: Response) => void;
    const ready = new Promise<Response>((resolve) => {
      release = resolve;
    });
    let associations = 0;
    upload
      .mockReset()
      .mockRejectedValueOnce(new Error("Нет связи"))
      .mockResolvedValue({ id: "00000000-0000-4000-8000-000000000042" });
    const router = await storefront("/checkout/payment", (url) => {
      switch (url.pathname) {
        case "/api/cart":
          return Response.json(filledCart);
        case "/api/auth/contact":
          return Response.json({ phone: null, telegramLinked: true, region: "VN" });
        case "/api/receiving":
          return Response.json({
            revision: 1,
            receiving: { mode: "pickup" },
            pickup: { address: "Магазин" },
            requiredDetails: [],
            savedAddresses: [],
            acceptingOrders: true,
          });
        case "/api/receiving/availability":
          return Response.json({ mode: "after_order", days: [], timeZone: "Asia/Ho_Chi_Minh" });
        case "/api/checkout/summary":
          return Response.json({
            currency: "VND",
            shortMinor: 0,
            totalMinor: 45000,
            acceptingOrders: true,
            paymentSettings: payment(required),
          });
        case "/api/quote":
          return ready;
        case "/api/checkout/receipt":
          associations++;
          return Response.json({});
        default:
          return new Response(null, { status: 404 });
      }
    });
    fireEvent.click(await screen.findByRole("button", { name: "Перевод" }));
    const attach = await screen.findByRole<HTMLButtonElement>("button", { name: "Прикрепить чек" });
    expect(attach.disabled).toBe(true);
    await act(async () => release(Response.json(quote(required))));
    await waitFor(() => expect(attach.disabled).toBe(false));
    expect(screen.queryByText("Вы вошли через Telegram")).toBeNull();
    const file = new File(["fixture"], "учебный-чек.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Чек"), { target: { files: [file] } });
    await screen.findByText(/Не удалось загрузить чек/);
    expect(associations).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
    await screen.findByRole("button", { name: "Заменить чек" });
    expect(associations).toBe(1);
    expect(JSON.parse(sessionStorage.getItem("korzina:korzina-demo-test2:receipt:v1") ?? "null")).toMatchObject({
      methodId: "bank-one",
    });
    fireEvent.click(screen.getByRole("button", { name: "Наличные" }));
    expect(screen.queryByRole("button", { name: "Заменить чек" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Перевод" }));
    await screen.findByRole("button", { name: "Заменить чек" });
    await router.navigate({ to: "/cart" });
    await router.navigate({ to: "/checkout/payment" });
    await screen.findByRole("button", { name: "Заменить чек" });
    upload.mockRejectedValueOnce(new Error("Замена не загрузилась"));
    fireEvent.change(screen.getByLabelText("Чек"), {
      target: { files: [new File(["new"], "замена.pdf", { type: "application/pdf" })] },
    });
    await screen.findByText(/Замена не загрузилась/);
    expect(screen.getByText("учебный-чек.pdf")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Заменить чек" }).disabled).toBe(false);
    expect(associations).toBe(1);
    expect(screen.getByRole("button", { name: "Перевод" }).getAttribute("aria-pressed")).toBe("true");
  },
);

it("BUG-041: zero total hides transfer and requires no receipt", async () => {
  let total = 45000;
  const router = await storefront("/checkout/payment", (url) => {
    if (url.pathname === "/api/auth/contact") return Response.json({ phone: null, telegramLinked: true, region: "VN" });
    if (url.pathname === "/api/receiving")
      return Response.json({
        revision: 1,
        receiving: { mode: "pickup" },
        pickup: { address: "Магазин" },
        requiredDetails: [],
        savedAddresses: [],
        acceptingOrders: true,
      });
    if (url.pathname === "/api/receiving/availability")
      return Response.json({ mode: "after_order", days: [], timeZone: "Asia/Ho_Chi_Minh" });
    if (url.pathname === "/api/checkout/summary")
      return Response.json({ currency: "VND", shortMinor: 0, totalMinor: 0, acceptingOrders: true });
    if (url.pathname === "/api/quote") return Response.json(quote(true, total));
    return Response.json(filledCart);
  });
  fireEvent.click(await screen.findByRole("button", { name: "Перевод" }));
  await screen.findByRole("button", { name: "Прикрепите чек, чтобы оформить" });
  total = 0;
  await router.options.context.qc.invalidateQueries({ queryKey: ["shop", "korzina-demo-test2", "quote"] });
  await screen.findByRole("button", { name: /Оформить/ });
  expect(screen.queryByRole("button", { name: "Прикрепить чек" })).toBeNull();
});
