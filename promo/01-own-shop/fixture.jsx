import { SellerTabs } from "./src/app/shell/SellerTabs";
import { CartPromoInput } from "./src/features/cart/ui/CartPromoInput";
import { StickyFooter } from "./src/ui/StickyFooter";
import React from "react";
import { createRoot } from "react-dom/client";
import { Heart, ShoppingBag, BadgePercent } from "lucide-react";
import { Screen } from "./src/app/shell/Screen";
import { HomeView } from "./src/features/catalog/ui/HomeView";
import { CartView } from "./src/features/cart/ui/CartView";
import { CartContinue } from "./src/features/checkout/ui/CartContinue";
import { DoneScreen } from "./src/features/checkout/ui/DoneScreen";
import { SellerComposition } from "./src/features/order-changes/ui/SellerComposition";
import { OrderDetails } from "./src/features/seller/ui/orders/OrderDetails";
import { OrderOverview } from "./src/features/seller/ui/orders/OrderOverview";
import { Header } from "./src/ui/Header";
import { StoreHeader } from "./src/ui/StoreHeader";
import { QuickChip } from "./src/ui/QuickChip";
import { FloatingActions } from "./src/ui/FloatingActions";
import { Button } from "./src/ui/Button";
const noop = () => {};
const lines = [
  ["bread", "Хлеб на закваске", 29000],
  ["croissant", "Круассан", 16000],
].map(([id, name, priceMinor]) => ({
  id,
  name,
  variantId: id,
  lineId: id,
  productId: id,
  quantity: 1,
  unit: "1 шт.",
  available: true,
  stock: 24,
  priceMinor,
  totalMinor: priceMinor,
  image: "assets/" + id + ".jpg",
}));
const currency = "RUB",
  amount = { currency, lines, totalMinor: 45000, itemsMinor: 45000, adjustments: [] };
const order = (window.order = {
  ...amount,
  number: 1042,
  customerName: "Анна",
  customerId: "anna",
  stage: "placed",
  payment: "cash",
  paymentStatus: "unpaid",
  time: { date: "2026-12-19", slotId: "19:00-20:00" },
  timeZone: "Europe/Moscow",
  permissions: { payments: true, assembly: true },
  packed: [],
  balance: { paidMinor: 0, outstandingMinor: 45000, debtMinor: 0, refundMinor: 0 },
  receiving: { mode: "delivery", address: "ул. Садовая, 12" },
  fulfillment: { mode: "delivery", feeMinor: 0 },
  receipts: [],
});
function Shop() {
  const [count, set] = React.useState(0);
  const quick = (
    <section className="q145-quick">
      <div className="q145-rail">
        {[
          [ShoppingBag, "Заказы"],
          [Heart, "Избранное"],
          [BadgePercent, "Скидки"],
        ].map(([Icon, name]) => (
          <QuickChip key={name} icon={<Icon size={18} />} onClick={noop}>
            {name}
          </QuickChip>
        ))}
      </div>
    </section>
  );
  return (
    <div className="q145-home">
      <Screen
        template="home"
        header={
          <StoreHeader
            name="Лавка у Марины"
            onAbout={noop}
            logo="frames/mark.png"
            logoShape="circle"
            onProfile={noop}
            onChat={noop}
          />
        }
      >
        <HomeView
          categories={["Выпечка", "Молочное", "Фрукты и ягоды", "Бакалея", "Завтраки"].map((name, i) => ({
            id: String(i),
            name,
            image:
              "assets/" + ["cat-bakery", "cat-milk", "cat-fruit", "col-family", "col-breakfast"][i] + ".jpg",
          }))}
          brands={[]}
          quick={quick}
          products={lines.map((p, i) => ({
            ...p,
            href: "#",
            currency,
            amountMinor: p.priceMinor,
            cart: { value: count > i ? 1 : 0, max: 24, onChange: () => set(i + 1) },
            action: (
              <button className="grid size-11 place-items-center">
                <Heart size={21} />
              </button>
            ),
          }))}
          onAllProducts={noop}
        />
      </Screen>
      <div className="fixed inset-x-3 bottom-(--floating-bottom) z-20">
        <FloatingActions
          totalMinor={[0, 29000, 45000][count]}
          count={count}
          currency={currency}
          onSearch={noop}
          onCart={noop}
        />
      </div>
    </div>
  );
}
function Cart() {
  return (
    <CartView
      favorite={
        <section className="b1-promo">
          <CartPromoInput input="" count={0} onChange={noop} />
        </section>
      }
      cart={amount}
      query={{}}
      checking={false}
      change={noop}
      back={noop}
      onMessages={noop}
      openLine={noop}
      method="delivery"
      shipping={{ mode: "delivery", available: true, tariff: "free", feeMinor: 0 }}
      total={{ totalMinor: 45000, deliveryMinor: 0 }}
      footer={<CartContinue summary={{ data: { ...amount, acceptingOrders: true } }} disabled={false} />}
    />
  );
}
function Seller() {
  return (
    <Screen
      className="r6-canvas"
      contentClassName="r6-content"
      header={
        <div className="r1-header">
          <Header
            onBack={noop}
            title="Заказ №1042"
            actions={<span id="r6-order-actions" className="flex" />}
          />
        </div>
      }
    >
      <div className="r6-order flex flex-col gap-3">
        <OrderOverview order={order} />
        <OrderDetails order={order} composition={<SellerComposition order={order} />} />
      </div>
      <div className="r6-footer fixed inset-x-0 bottom-(--tab-height) z-20 mx-auto max-w-(--content-max)">
        <StickyFooter>
          <Button full>{order.stage === "accepted" ? "Сборка завершена" : "Принять"}</Button>
        </StickyFooter>
      </div>
      <SellerTabs store="marina" promotions />
    </Screen>
  );
}
window.show = (key) => {
  order.stage = key === "accepted" ? "accepted" : "placed";
  const C = { shop: Shop, cart: Cart, done: DoneScreen, seller: Seller, accepted: Seller }[key];
  root.render(<C />);
};
const root = createRoot(document.querySelector("#root"));
