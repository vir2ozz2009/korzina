import { useNavigate } from "@tanstack/react-router";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { EmptyState } from "../../../ui/EmptyState";

export function BuyerEditorBlocked({
  number,
  reason,
  unknown,
  check,
}: {
  number: number;
  reason?: string;
  unknown: boolean;
  check: () => void;
}) {
  const navigate = useNavigate();
  const replacement = reason === "Сначала ответьте на замену";
  return (
    <div className="c153-editor-blocked">
      <EmptyState
        title={unknown ? "Не удалось проверить, сохранились ли изменения" : (reason ?? "Заказ недоступен")}
        action={unknown ? "Проверить" : replacement ? "К предложению" : "К заказу"}
        onAction={() => {
          if (unknown) check();
          else
            void navigate({
              to: replacement ? "/orders/$number/changes" : "/orders/$number",
              params: { number: String(number) },
              search: buyerOrderSearch,
              ignoreBlocker: true,
            });
        }}
      />
    </div>
  );
}
