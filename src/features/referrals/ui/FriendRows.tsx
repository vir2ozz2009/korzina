import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { StatusPill } from "../../../ui/StatusPill";
import type { BuyerPage, SellerPage } from "../api";
export function FriendRows({
  items,
  currency,
  reward,
  more,
  loading,
  load,
  openCustomer,
  openOrder,
}: {
  items: (BuyerPage["items"][number] | SellerPage["items"][number])[];
  currency: string;
  reward: number;
  more: boolean;
  loading: boolean;
  load: () => void;
  openCustomer?: (id: string) => void;
  openOrder?: (number: number) => void;
}) {
  return (
    <Card className="[&_.text-micro]:[font-variation-settings:'wght'_400]">
      <h2 className="text-title-3">{openCustomer ? "Приглашения" : "Ваши друзья"}</h2>
      {items.map((f) => (
        <div className="grid gap-1.25 border-t border-border py-3 first-of-type:border-0 first-of-type:pt-0" key={f.id}>
          <div className="flex min-w-0 items-center justify-between gap-3">
            <span className="text-label">{f.name}</span>
            <StatusPill
              tone={
                f.status === "Награда получена" ? "success" : f.status === "Друг оформил заказ" ? "warning" : "neutral"
              }
            >
              {f.status}
            </StatusPill>
          </div>
          {f.rewardMinor !== reward && (
            <p className="text-caption leading-4.5 font-normal text-muted-foreground">
              Обещанная награда — {formatMinor(f.rewardMinor, currency)}
            </p>
          )}
          {("recipientId" in f || "order" in f) && (
            <div className="flex gap-4">
              {"recipientId" in f && f.recipientId && openCustomer && (
                <button
                  type="button"
                  className="min-h-11 text-small font-semibold text-primary-strong"
                  onClick={() => openCustomer(f.recipientId as string)}
                >
                  Покупатель
                </button>
              )}
              {"order" in f && f.order && openOrder && (
                <button
                  type="button"
                  className="min-h-11 text-small font-semibold text-primary-strong"
                  onClick={() => openOrder(f.order as number)}
                >
                  {`Заказ №${f.order}`}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {more && (
        <Button full variant="secondary" loading={loading} onClick={load}>
          Показать ещё
        </Button>
      )}
    </Card>
  );
}
