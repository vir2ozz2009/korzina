import { useNavigate } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { Button } from "../../../ui/Button";
import { StickyFooter } from "../../../ui/StickyFooter";
import { PhoneExit } from "../../contact";

export type CheckoutStep = "address" | "time" | "payment" | "receipt" | "login" | "submit" | "cart" | "help";
export function CheckoutFooter({
  step,
  amount,
  disabled,
  timeError,
  timeEmpty = false,
  address,
  time,
  login,
  submit,
}: {
  step: CheckoutStep;
  amount?: string;
  disabled: boolean;
  timeError: boolean;
  timeEmpty?: boolean;
  address: () => void;
  time: () => void;
  login: () => void;
  submit: () => void;
}) {
  const navigate = useNavigate();
  const labels = {
    cart: "К корзине",
    help: "Помощь с заказом",
    address: "Укажите адрес",
    time: timeError ? "Повторить" : timeEmpty ? "Обновить время" : "Выберите время",
    payment: "Выберите способ оплаты",
    receipt: "Прикрепите чек, чтобы оформить",
    login: "Войти через Telegram",
    submit: amount ? `Оформить заказ · ${amount}` : "Проверяем заказ…",
  };
  function next() {
    if (step === "cart") void navigate({ to: "/cart", search: (previous) => ({ shop: previous.shop }) });
    else if (step === "help") document.getElementById("checkout-help")?.click();
    else if (step === "address") address();
    else if (step === "time") {
      document.querySelector(".c34-time button")?.scrollIntoView({ block: "center" });
      time();
    } else if (step === "payment") {
      const element = document.getElementById("c34-payment-block");
      element?.scrollIntoView({ block: "center" });
      element?.querySelector("button")?.focus();
    } else if (step === "receipt") document.querySelector<HTMLInputElement>('input[aria-label="Чек"]')?.click();
    else if (step === "login") login();
    else submit();
  }
  return (
    <StickyFooter floating>
      <div className="b1-checkout-login">
        <Button
          full
          size="xl"
          className="shadow-float"
          disabled={disabled}
          icon={step === "login" ? <Send size={16} /> : undefined}
          onClick={next}
        >
          {labels[step]}
        </Button>
        {step === "login" && <PhoneExit />}
      </div>
    </StickyFooter>
  );
}

export function checkoutStep(state: {
  cart: boolean;
  receiving: boolean;
  time: boolean;
  noMethods: boolean;
  payment: boolean;
  receipt: boolean;
  contact: boolean;
}): CheckoutStep {
  if (state.cart) return "cart";
  if (!state.receiving) return "address";
  if (!state.time) return "time";
  if (state.noMethods) return "help";
  if (!state.payment) return "payment";
  if (!state.receipt) return "receipt";
  return state.contact ? "submit" : "login";
}
