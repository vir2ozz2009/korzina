import { Bell, Bike, Check, Package, Store, X } from "lucide-react";
import type { OrderStage, PaymentState } from "../../../../shared/contracts/buyer-order";
import { formatMinor } from "../../../../shared/money";
import { OrderStageScale, orderStageClasses } from "../../../../ui/OrderStageScale";
import { StatusPill } from "../../../../ui/StatusPill";

export const methodLabel = { delivery: "Доставка", pickup: "Самовывоз" } as const;
export const stages = {
  placed: { label: "Новый", section: "Новые", Icon: Bell },
  accepted: { label: "Собирается", section: "Собираются", Icon: Package },
  ready: { label: "Ждёт выдачи", section: "Ждут выдачи", Icon: Store },
  handed: { label: "У курьера", section: "У курьера", Icon: Bike },
  completed: { label: "Выдан", section: "", Icon: Check },
  cancelled: { label: "Отменён", section: "", Icon: X },
} as const;

export function stageLabel(stage: OrderStage, method: keyof typeof methodLabel) {
  if (method === "delivery" && stage === "ready") return "Ждёт курьера";
  if (method === "delivery" && stage === "completed") return "Доставлен";
  return stages[stage].label;
}
export function StagePill({
  stage,
  method,
  legacy = false,
}: {
  stage: OrderStage;
  method: keyof typeof methodLabel;
  legacy?: boolean;
}) {
  const Icon = stages[stage].Icon;
  if (legacy)
    return (
      <StatusPill tone="primary">
        <span className="inline-flex items-center gap-1">
          <Icon aria-hidden="true" size={14} />
          {stageLabel(stage, method)}
        </span>
      </StatusPill>
    );
  return <span className={`r6-pill ${orderStageClasses[stage].pill}`}>{stageLabel(stage, method)}</span>;
}

export function PaymentPill({
  status,
  stage,
  debt,
  refund,
  currency,
  legacy = false,
}: {
  legacy?: boolean;
  status: PaymentState;
  stage: OrderStage;
  debt?: number;
  refund?: number;
  currency?: string;
}) {
  if (refund && currency)
    return (
      <StatusPill tone="warning">
        {stage === "cancelled" ? "Вернуть" : "Клиент переплатил"} {formatMinor(refund, currency)}
      </StatusPill>
    );
  if (debt && currency)
    return <StatusPill tone={legacy ? "danger" : "warning"}>Долг клиента {formatMinor(debt, currency)}</StatusPill>;
  if (status === "confirmed") return legacy ? <StatusPill tone="success">Оплачен</StatusPill> : null;
  return <StatusPill tone="warning">{status === "pending_review" ? "Чек на проверке" : "Не оплачен"}</StatusPill>;
}

export function StageProgress(props: {
  stage: OrderStage;
  method: keyof typeof methodLabel;
  compact?: boolean;
  legacy?: boolean;
}) {
  if (props.legacy) {
    const steps =
      props.method === "delivery"
        ? ["placed", "accepted", "ready", "handed", "completed"]
        : ["placed", "accepted", "ready", "completed"];
    return (
      <div title={stageLabel(props.stage, props.method)} className="flex gap-1.5">
        {steps.map((step, i) => (
          <div key={step} className="min-w-0 flex-1">
            <div className={`h-1.5 rounded-pill ${i <= steps.indexOf(props.stage) ? "bg-primary" : "bg-secondary"}`} />
          </div>
        ))}
      </div>
    );
  }
  return <OrderStageScale {...props} label={stageLabel(props.stage, props.method)} />;
}
