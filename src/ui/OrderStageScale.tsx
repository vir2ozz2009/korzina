import type { OrderStage } from "../shared/contracts/buyer-order";

export const orderStageClasses = {
  placed: {
    pill: "bg-(--stage-new-soft) text-(--stage-new-text)",
    text: "text-(--stage-new-text)",
    bar: "bg-(--stage-new)",
  },
  accepted: {
    pill: "bg-(--stage-pack-soft) text-(--stage-pack-text)",
    text: "text-(--stage-pack-text)",
    bar: "bg-(--stage-pack)",
  },
  ready: {
    pill: "bg-(--stage-ready-soft) text-(--stage-ready-text)",
    text: "text-(--stage-ready-text)",
    bar: "bg-(--stage-ready)",
  },
  handed: {
    pill: "bg-(--stage-courier-soft) text-(--stage-courier-text)",
    text: "text-(--stage-courier-text)",
    bar: "bg-(--stage-courier)",
  },
  completed: {
    pill: "bg-(--stage-done-soft) text-(--stage-done-text)",
    text: "text-(--stage-done-text)",
    bar: "bg-(--stage-done)",
  },
  cancelled: {
    pill: "bg-status-danger text-status-danger-foreground",
    text: "text-status-danger-foreground",
    bar: "bg-status-danger",
  },
};

export function OrderStageScale({
  stage,
  method,
  compact = false,
  label,
}: {
  stage: OrderStage;
  method: "delivery" | "pickup";
  compact?: boolean;
  label: string;
}) {
  if (stage === "cancelled") return null;
  const steps: OrderStage[] =
    method === "delivery"
      ? ["placed", "accepted", "ready", "handed", "completed"]
      : ["placed", "accepted", "ready", "completed"];
  const labels =
    method === "delivery"
      ? ["Новый", "Сборка", "Ждёт", "У курьера", "Доставлен"]
      : ["Новый", "Сборка", "Ждёт", "Выдан"];
  return (
    <div
      className={compact ? "r6-row-stage-scale" : "order-stage-scale r6-scale"}
      style={{ display: "grid", gap: 4, gridTemplateColumns: `repeat(${steps.length},minmax(0,1fr))` }}
      aria-hidden={compact || undefined}
      role="img"
      aria-label={compact ? undefined : `Этап заказа: ${label}`}
    >
      {steps.map((step, index) => {
        return (
          <div key={step} className={step === stage ? `current ${orderStageClasses[step].text}` : undefined}>
            <i
              className={`block rounded-pill ${compact ? "h-1" : "h-1.5"} ${index <= steps.indexOf(stage) ? orderStageClasses[step].bar : "bg-border"}`}
            />
            {!compact && (
              <span className={step === stage ? orderStageClasses[step].text : undefined}>{labels[index]}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
