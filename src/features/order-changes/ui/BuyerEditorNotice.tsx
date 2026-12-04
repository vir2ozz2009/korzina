import { errorKind, HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";

export function BuyerEditorNotice({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div
      role="alert"
      className="c153-quote-notice space-y-2 rounded-md bg-status-warning p-3 text-meta text-status-warning-foreground"
    >
      <p>{errorKind(error) === "retry" ? "Не удалось обновить итог" : error.message}</p>
      <Button full variant="secondary" onClick={retry}>
        {error instanceof HttpError
          ? error.code === "VERSION_CONFLICT"
            ? "Обновить заказ"
            : error.code === "QUOTE_CHANGED"
              ? "Проверить новую сумму"
              : error.code === "STOCK_CHANGED"
                ? "Обновить количество"
                : "Повторить сверку"
          : "Повторить сверку"}
      </Button>
    </div>
  );
}
