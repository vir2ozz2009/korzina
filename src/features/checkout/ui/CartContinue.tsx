import { useNavigate } from "@tanstack/react-router";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { StickyFooter } from "../../../ui/StickyFooter";
import type { usePurchaseSummary } from "../api";

export function CartContinue({
  summary,
  disabled,
  receivingUnavailable = false,
}: {
  revision: number;
  summary: ReturnType<typeof usePurchaseSummary>;
  disabled: boolean;
  receivingUnavailable?: boolean;
  address: () => void;
  contact: () => void;
  actionLabel?: string;
}) {
  const navigate = useNavigate();
  const data = summary.isError ? undefined : summary.data;
  const home = () => void navigate({ to: "/", search: (previous) => ({ shop: previous.shop }) });
  if (!data?.currency)
    return summary.isError ? (
      <div role="alert">
        Не удалось пересчитать заказ <Button onClick={() => void summary.refetch()}>Повторить</Button>
      </div>
    ) : null;
  const short = data.shortMinor > 0;
  const paused = !data.acceptingOrders || !!(data.method && data.unavailable?.[data.method]);
  return (
    <StickyFooter floating>
      <Button
        full
        size="lg"
        className="shadow-float"
        disabled={disabled || summary.isFetching}
        subtitle={
          short && !paused && !receivingUnavailable
            ? `Минимальная сумма заказа — ${formatMinor(data.minimumMinor, data.currency)}`
            : undefined
        }
        onClick={
          receivingUnavailable
            ? home
            : paused
              ? () => {
                  const choice = document.querySelector<HTMLButtonElement>(".c34-cart-receiving button:enabled");
                  choice?.scrollIntoView({ block: "center" });
                  choice?.focus();
                }
              : short
                ? home
                : () => void navigate({ to: "/checkout/payment", search: (previous) => ({ shop: previous.shop }) })
        }
      >
        {receivingUnavailable
          ? "К покупкам"
          : paused
            ? "Выберите получение"
            : short
              ? `Добавьте ещё ${formatMinor(data.shortMinor, data.currency)}`
              : `К оформлению · ${formatMinor(data.totalMinor, data.currency)}`}
      </Button>
    </StickyFooter>
  );
}
