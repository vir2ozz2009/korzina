import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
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
  const footer = useRef<HTMLDivElement>(null);
  const hasSummary = !!data?.currency;
  useLayoutEffect(() => {
    if (!hasSummary) return;
    const node = footer.current;
    const content = node?.closest<HTMLElement>(".ct-scroll");
    if (!node || !content) return;
    const reserve = () =>
      content.style.setProperty("--ct-footer-height", `${Math.ceil(node.getBoundingClientRect().height)}px`);
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(node);
    return () => {
      observer.disconnect();
      content.style.removeProperty("--ct-footer-height");
    };
  }, [hasSummary]);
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
      <div ref={footer} className="b1-cart-footer ct-footer">
        <Button
          full
          size="xl"
          className="b1-main-button shadow-float"
          disabled={disabled || summary.isFetching || short}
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
                ? `Минимальная сумма заказа — ${formatMinor(data.minimumMinor, data.currency)}`
                : `К оформлению · ${formatMinor(data.totalMinor, data.currency)}`}
        </Button>
      </div>
    </StickyFooter>
  );
}
