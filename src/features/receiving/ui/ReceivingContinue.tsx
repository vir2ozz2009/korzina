import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { QuoteResponse } from "../../../shared/contracts/checkout";
import { hasFreeDeliveryBenefit } from "../../../shared/delivery-benefit";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { isTimeAvailable, requiresReceivingTime } from "../../../shared/receiving-hours";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Divider } from "../../../ui/Divider";
import { StickyFooter } from "../../../ui/StickyFooter";
import { useCart } from "../../cart";
import { usePrepareQuote, usePurchaseSummary } from "../../checkout";
import type { ReceivingState } from "../api";
import type { useReceivingTime } from "../useReceivingTime";

export function ReceivingContinue({
  data,
  timeSelection,
  onTime,
  onDetails,
}: {
  data: ReceivingState;
  timeSelection: ReturnType<typeof useReceivingTime>;
  onTime: () => void;
  onDetails: (field: ReceivingState["requiredDetails"][number]) => void;
}) {
  const navigate = useNavigate();
  const { schedule, needsTime, checking, error: timeError } = timeSelection;
  const { query: cart } = useCart();
  const summary = usePurchaseSummary(data.revision);
  const prepare = usePrepareQuote();
  const [updated, setUpdated] = useState<QuoteResponse>();
  const currentUpdate = updated?.revision === data.revision ? updated : undefined;
  const total = summary.data;
  const selection = data.receiving;
  const toCart = () => void navigate({ to: "/cart", search: (previous) => ({ shop: previous.shop }) });
  const toPayment = () => void navigate({ to: "/checkout/payment", search: (previous) => ({ shop: previous.shop }) });
  if (summary.isFetching) return null;
  if (summary.isError)
    return (
      <Card role="alert">
        Не удалось пересчитать заказ{" "}
        <Button variant="secondary" onClick={() => void summary.refetch()}>
          Повторить
        </Button>
      </Card>
    );
  if (!selection || !total?.currency) return null;
  if (!total.acceptingOrders || total.unavailable?.[selection.mode])
    return (
      <Card role="status">
        <p>{total.closedMessage ?? total.unavailable?.[selection.mode] ?? "Магазин временно не принимает заказы"}</p>
        <Button full variant="secondary" onClick={toCart}>
          В корзину
        </Button>
      </Card>
    );
  if (total.shortMinor > 0 || !total.hasItems || !data.availability?.available) {
    return (
      <Card role="alert">
        <p>
          {total.shortMinor > 0
            ? `Добавьте товаров ещё на ${formatMinor(total.shortMinor, total.currency)}`
            : !total.hasItems
              ? "Корзина пуста"
              : "Проверьте способ получения"}
        </p>
        <Button full onClick={toCart}>
          В корзину
        </Button>
      </Card>
    );
  }

  async function next() {
    if (selection?.mode === "delivery") {
      const missing = data.requiredDetails.find((field) => !selection[field]?.trim());
      if (missing) return onDetails(missing);
    }
    if (needsTime) return onTime();
    try {
      const quote = await prepare.mutateAsync();
      if (quote.totalMinor !== total?.totalMinor) setUpdated(quote);
      else toPayment();
    } catch (error) {
      if (error instanceof HttpError && error.code === "SLOT_TAKEN") {
        const current = await schedule.refetch();
        if (data.time && current.data && !isTimeAvailable(current.data.mode, current.data.days, data.time))
          prepare.reset();
        if (current.data && requiresReceivingTime(current.data.mode, current.data.days)) onTime();
      }
    }
  }

  return (
    <>
      {prepare.error && <Card role="alert">{prepare.error.message}</Card>}
      {currentUpdate && !needsTime && (
        <Card role="alert">
          <p>Условия заказа изменились</p>
          <p>Было {formatMinor(total.totalMinor, total.currency)}</p>
          <p>Стало {formatMinor(currentUpdate.totalMinor, currentUpdate.currency)}</p>
          <Button full disabled={checking || !!timeError} onClick={toPayment}>
            Подтвердить и к оплате
          </Button>
        </Card>
      )}
      <Card className="r1-totals">
        {data.availability.mode === "delivery" &&
          (() => {
            const delivery = data.availability;
            const courier = delivery.payee === "courier";
            const fee = courier ? delivery.feeMinor : total.deliveryMinor;
            const free =
              hasFreeDeliveryBenefit(cart.data?.delivery?.benefit) ||
              delivery.tariff === "free" ||
              (!delivery.unverified && delivery.feeMinor !== null && fee === 0);
            const late = !free && (fee === null || delivery.unverified);
            return (
              <div className="r1-money flex min-w-0 items-baseline justify-between gap-3 [&>span]:min-w-0 [&>span]:wrap-anywhere [&>strong]:max-w-2/3 [&>strong]:text-right [&>strong]:wrap-anywhere">
                <span>{courier && !free && !late ? "Оплата курьеру" : "Доставка"}</span>
                <span className="text-right">
                  {free ? "Бесплатно" : late ? "Согласуем после заказа" : formatMinor(fee ?? 0, total.currency)}
                </span>
              </div>
            );
          })()}
        {data.availability.mode === "delivery" && <Divider />}
        <div className="r1-money flex min-w-0 items-baseline justify-between gap-3 [&>span]:min-w-0 [&>span]:wrap-anywhere [&>strong]:max-w-2/3 [&>strong]:text-right [&>strong]:wrap-anywhere">
          <span className="text-label">К оплате</span>
          <strong className="text-title-3">{formatMinor(total.totalMinor, total.currency)}</strong>
        </div>
      </Card>
      <StickyFooter floating>
        <Button
          full
          size="xl"
          className="shadow-float"
          loading={prepare.isPending}
          disabled={checking || !!timeError || !!currentUpdate}
          onClick={() => void next()}
        >
          {needsTime ? "Выбрать время" : `К оплате · ${formatMinor(total.totalMinor, total.currency)}`}
        </Button>
      </StickyFooter>
    </>
  );
}
