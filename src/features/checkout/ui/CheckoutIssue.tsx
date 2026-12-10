import { useNavigate } from "@tanstack/react-router";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";

export function CheckoutIssue({
  message,
  cart,
  receiving,
  retry,
}: {
  message: string;
  cart: boolean;
  receiving: boolean;
  retry: () => void;
}) {
  const navigate = useNavigate();
  return (
    <Card role="alert">
      <p>{message}</p>
      <Button
        full
        variant="secondary"
        onClick={() => {
          if (cart) void navigate({ to: "/cart", search: (previous) => ({ shop: previous.shop }), replace: true });
          else retry();
        }}
      >
        {cart ? "К корзине" : receiving ? "Проверить получение" : "Повторить"}
      </Button>
    </Card>
  );
}

export const cartIssueCodes = [
  "OUT_OF_ZONE",
  "PICKUP_UNAVAILABLE",
  "QUOTE_CHANGED",
  "MIN_ORDER_SUM",
  "UNAUTHORIZED",
  "SHOP_CLOSED",
];
