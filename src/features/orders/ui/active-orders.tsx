import { useNavigate } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { cabinetStorefront } from "../../../app/cabinet-storefront";
import { telegramLaunch } from "../../../app/telegram/launch";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { OrderStage } from "../../../shared/contracts/buyer-order";
import { formatInterval, formatShopDay, shopDateTime } from "../../../shared/datetime";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch, shopTimeZone } from "../../../shared/shop-api";
import { hasBuyerMarker } from "../../../shared/shop-session";
import { Button } from "../../../ui/Button";
import { useHomeRail } from "../../../ui/useHomeRail";
import { useContact } from "../../contact";
import { useActiveOrders } from "../api";

const orderStages: Record<OrderStage, string> = {
  placed: "Оформлен",
  accepted: "Собираем",
  handed: "Передан курьеру",
  ready: "Готов к выдаче",
  completed: "Завершён",
  cancelled: "Отменён",
};
export function buyerStageLabel(stage: OrderStage, method?: "delivery" | "pickup") {
  if (stage === "ready" && method === "delivery") return "Собираем";
  if (stage === "completed" && method) return method === "pickup" ? "Выдан" : "Доставлен";
  return orderStages[stage];
}
export function ActiveOrders() {
  const contact = useContact(false);
  const enabled =
    !cabinetStorefront && !!(hasBuyerMarker() || contact.data?.phone || contact.data?.telegramLinked || telegramLaunch);
  const query = useActiveOrders(enabled);
  const navigate = useNavigate();
  const access = query.isError && errorKind(query.error) === "access";
  const orders =
    enabled && !access
      ? [...(query.data?.data.orders ?? [])].sort((a, b) => {
          const priority = (o: typeof a) => (o.debtMinor ? 0 : o.changeId ? 1 : 2);
          return priority(a) - priority(b);
        })
      : [];
  const { beforeOpen, ...rail } = useHomeRail(
    `orders:${buyerSessionEpoch()}`,
    orders.map((o) => String(o.number)),
  );
  if (!enabled || access || (!orders.length && !query.isError)) return null;
  return (
    <section className="q145-orders" aria-label="Активные заказы">
      {!!orders.length && (
        <div {...rail} className={`q145-order-rail ${orders.length === 1 ? "q145-order-single" : ""}`}>
          {orders.map((o) => (
            <article
              key={o.number}
              data-rail-item={o.number}
              className={`q145-order ${o.debtMinor ? "q145-order-debt" : o.changeId ? "q145-order-change" : ""}`}
            >
              <button
                type="button"
                className="q145-order-main"
                onClick={() => {
                  beforeOpen(String(o.number));
                  void navigate({
                    to: !o.debtMinor && o.changeId ? "/orders/$number/changes" : "/orders/$number",
                    params: { number: String(o.number) },
                    search: buyerOrderSearch,
                  });
                }}
                aria-label={`${o.debtMinor ? `Доплатите ${formatMinor(o.debtMinor, o.currency!)}` : o.changeId ? "Магазин предлагает замену" : buyerStageLabel(o.stage, o.method)}. Заказ №${o.number}`}
              >
                {!o.debtMinor && !o.changeId && <Package size={20} strokeWidth={1.8} aria-hidden />}
                <span>
                  <strong>
                    {o.debtMinor
                      ? `Доплатите ${formatMinor(o.debtMinor, o.currency!)} ›`
                      : o.changeId
                        ? "Магазин предлагает замену ›"
                        : `Заказ №${o.number} · ${buyerStageLabel(o.stage, o.method)}`}
                  </strong>
                  <span>
                    {o.debtMinor || o.changeId
                      ? `Заказ №${o.number}`
                      : o.time &&
                        `${formatShopDay(o.time.date, shopTimeZone, Date.now(), true)}${o.time.slotId ? `, ${formatInterval(o.time.slotId)}` : ""}`}
                  </span>
                </span>
              </button>
            </article>
          ))}
        </div>
      )}
      {query.isError && (
        <div className="q145-error" role="alert">
          <span>
            {orders.length
              ? `Обновлено ${shopDateTime(query.dataUpdatedAt, shopTimeZone).time}`
              : "Не удалось обновить"}
          </span>
          <Button variant="ghost" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </div>
      )}
    </section>
  );
}
