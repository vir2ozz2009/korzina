import { useQuery } from "@tanstack/react-query";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Checkbox } from "../../../../ui/Checkbox";
import { SkeletonBlock } from "../../../../ui/SkeletonBlock";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
import type { BatchSelection } from "../../personal-batch-api";
export function OfferNotification({
  store,
  selection,
  notify,
  onChange,
}: {
  store: string;
  selection: BatchSelection;
  notify: boolean;
  onChange: (value: boolean) => void;
}) {
  const query = useQuery({
    queryKey: ["seller-personal-offers", store, "notify-preview", selection],
    retry: false,
    queryFn: async ({
      signal,
    }): Promise<{ total: number; eligible: number; reasons: { label: string; count: number }[] }> =>
      (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers/notification-preview"), {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selection }),
        })
      ).json(),
  });
  return (
    <Card className="notify-issue">
      <Checkbox label="Уведомить в Telegram" checked={notify} onChange={(e) => onChange(e.target.checked)} />
      {query.data ? (
        <div className="border-t border-border pt-3 space-y-2">
          <p className="text-label">Получат предложение: {query.data.total}</p>
          <p className="text-label">
            Можно уведомить в Telegram: {query.data.eligible} из {query.data.total}
          </p>
          {!!query.data.reasons.length && (
            <ul className="grid gap-2 text-small text-muted-foreground">
              {query.data.reasons.map((r) => (
                <li key={r.label} className="flex items-baseline gap-4 justify-between">
                  <span className="min-w-0 wrap-anywhere">{r.label}</span>
                  <span>{r.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : query.isError ? (
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Повторить
        </Button>
      ) : (
        <SkeletonBlock className="h-24" />
      )}
      <p className="text-small text-muted-foreground">
        {query.isError
          ? "Не удалось проверить получателей"
          : notify
            ? "Не отправим тем, кто отказался от скидок."
            : "Уведомление не запрошено"}
      </p>
    </Card>
  );
}
