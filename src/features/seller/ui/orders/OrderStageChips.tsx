import type { SellerOrderPage } from "../../../../shared/contracts/seller-order";
import { orderStageClasses } from "../../../../ui/OrderStageScale";

type Stage = "placed" | "accepted" | "ready" | "handed";
export function OrderStageChips({
  chip,
  counts,
  select,
}: {
  chip?: Stage;
  counts?: SellerOrderPage["counts"];
  select: (stage?: Stage) => void;
}) {
  return (
    <fieldset className="r6-chips" aria-label="Этапы заказа">
      {([undefined, "placed", "accepted", "ready", "handed"] as const).map((stage, index) => (
        <button type="button" key={stage ?? "all"} aria-pressed={chip === stage} onClick={() => select(stage)}>
          {stage && <i className={`r6-dot ${orderStageClasses[stage].bar}`} />}
          {["Все", "Новые", "Собираются", "Ждут", "У курьера"][index]} ·{" "}
          {counts
            ? stage
              ? (counts[stage] ?? 0)
              : ["placed", "accepted", "ready", "handed"].reduce(
                  (n, k) => n + (counts[k as keyof typeof counts] ?? 0),
                  0,
                )
            : "—"}
        </button>
      ))}
    </fieldset>
  );
}
