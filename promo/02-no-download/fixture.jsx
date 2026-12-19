import { CartSignIn } from "./src/features/cart/ui/CartSignIn";
import { Toast } from "./src/ui/Toast";
import { CartPromoInput } from "./src/features/cart/ui/CartPromoInput";
import React from "react";
import { createRoot } from "react-dom/client";
import { Heart, ShoppingBag, BadgePercent } from "lucide-react";
import { Screen } from "./src/app/shell/Screen";
import { HomeView } from "./src/features/catalog/ui/HomeView";
import { CartView } from "./src/features/cart/ui/CartView";
import { CartContinue } from "./src/features/checkout/ui/CartContinue";
import { DoneScreen } from "./src/features/checkout/ui/DoneScreen";
import { StoreHeader } from "./src/ui/StoreHeader";
import { QuickChip } from "./src/ui/QuickChip";
import { FloatingActions } from "./src/ui/FloatingActions";
const noop = () => {};
const products = [
  ["bread", "Хлеб на закваске", 29000],
  ["croissant", "Круассан", 16000],
  ["milk", "Молоко 3,2%", 11900, "1 л"],
  ["strawberry", "Клубника", 59000, "500 г"],
  ["curd", "Творог 5%", 21000, "300 г"],
  ["cat-milk", "Молоко 2,5%", 10900, "1 л"],
].map(([photo, name, priceMinor, unit = "1 шт."], id) => ({
  id,
  name,
  variantId: id,
  lineId: id,
  productId: id,
  quantity: 1,
  unit,
  available: true,
  stock: 24,
  priceMinor,
  totalMinor: priceMinor,
  image: "assets/" + photo + (id < 2 || photo === "cat-milk" ? ".jpg" : ".webp"),
}));
const lines = [products[2]];
const currency = "RUB",
  amount = { currency, lines, totalMinor: 11900, itemsMinor: 11900, adjustments: [] };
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
  balance: { paidMinor: 0, outstandingMinor: 11900, debtMinor: 0, refundMinor: 0 },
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
          products={products.map((p, i) => ({
            ...p,
            href: "#",
            currency,
            amountMinor: p.priceMinor,
            cart: { value: i === 2 ? count : 0, max: 24, onChange: set },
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
          totalMinor={11900 * count}
          count={count}
          currency={currency}
          onSearch={noop}
          onCart={noop}
        />
      </div>
    </div>
  );
}
function Cart({ linked, notice }) {
  return (
    <CartView
      favorite={
        <section className="b1-promo">
          <CartPromoInput input="" count={0} onChange={noop} />
        </section>
      }
      cashback={linked ? null : <CartSignIn onTelegram={noop} />}
      after={notice ? <Toast message="Вы вошли через Telegram" onClose={noop} /> : null}
      cart={amount}
      query={{}}
      checking={false}
      change={noop}
      back={noop}
      onMessages={noop}
      openLine={noop}
      method="delivery"
      shipping={{ mode: "delivery", available: true, tariff: "free", feeMinor: 0 }}
      total={{ totalMinor: 11900, deliveryMinor: 0 }}
      footer={<CartContinue summary={{ data: { ...amount, acceptingOrders: true } }} disabled={false} />}
    />
  );
}

const root = createRoot(document.querySelector("#root"));
window.show = (key) => {
  root.render(
    key === "shop" ? (
      <Shop />
    ) : key === "done" ? (
      <DoneScreen />
    ) : (
      <Cart linked={key !== "cart"} notice={key === "success"} />
    ),
  );
};
