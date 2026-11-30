import { useNavigate, useRouterState } from "@tanstack/react-router";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { useToast } from "../../../../app/shell/ToastProvider";
import { defaultShopTimeZone, formatShopDate } from "../../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { useCabinet } from "../../api";
import type { usePersonalDetail } from "../../customer-api";
import { GroupRevoke } from "./GroupRevoke";

export function PersonalDetailCard({
  store,
  offer,
  timeZone,
  revoke,
  repeat,
}: {
  store: string;
  offer: NonNullable<ReturnType<typeof usePersonalDetail>["data"]>;
  timeZone?: string;
  revoke: () => void;
  repeat: () => void;
}) {
  const cabinet = useCabinet(store);
  const shop = cabinet.data?.current;
  const orders = shop?.role === "owner" || shop?.permissions.includes("orders");
  const navigate = useNavigate();
  const href = useRouterState({ select: (state) => state.location.href });
  const toast = useToast();
  const terms = offer.terms;
  const labels: Record<string, string> = {
    active: "Действует",
    used: "Использовано",
    expired: "Истекло",
    revoked: "Отозвано",
  };
  const value =
    terms.discount.type === "percent"
      ? `${fromBasisPoints(terms.discount.value)}%`
      : formatMinor(terms.discount.value, offer.currency);
  const until = offer.expiresAt
    ? `до ${formatShopDate(offer.expiresAt - 1, timeZone ?? defaultShopTimeZone)} включительно`
    : "без срока";
  const summary = [
    value,
    terms.scope.type === "all"
      ? "Товары без скидки"
      : offer.scopeNames?.slice(0, 3).join(", ") || `Выбранные товары · ${terms.scope.ids.length}`,
    terms.minimumMinor ? `Минимум ${formatMinor(terms.minimumMinor, offer.currency)}` : "Без минимальной суммы",
    offer.goal === "next" ? "1 раз" : "На каждый заказ",
    until,
    terms.kind === "code" ? "Промокод" : "Автоматически",
  ].join(" · ");
  return (
    <>
      <Card>
        {orders ? (
          <ListItem
            title={offer.recipientName}
            onClick={() => {
              rememberCustomerSource(`/seller/customers/${encodeURIComponent(offer.recipientId)}`, href);
              void navigate({ to: "/seller/customers/$id", params: { id: offer.recipientId }, search: { store } });
            }}
          />
        ) : (
          <p>{offer.recipientName}</p>
        )}
        <p>
          <span
            className={`inline-block rounded-pill px-2 py-1 text-small ${offer.status === "active" ? "bg-status-success text-status-success-foreground" : offer.status === "revoked" ? "bg-status-danger text-status-danger-foreground" : "bg-status-neutral text-status-neutral-foreground"}`}
          >
            {labels[offer.status] ?? offer.status}
          </span>
        </p>
        <p>{summary}</p>
        {offer.scopeNames?.length > 3 && (
          <details>
            <summary>Ещё {offer.scopeNames.length - 3}</summary>
            <p>{offer.scopeNames.slice(3).join(", ")}</p>
          </details>
        )}
        {terms.discount.type === "percent" && terms.discount.capMinor && (
          <p>Максимум {formatMinor(terms.discount.capMinor, offer.currency)}</p>
        )}
        <p className="text-small text-muted-foreground">По времени магазина ({timeZone ?? defaultShopTimeZone})</p>
        <div className="flex justify-between">
          <span>Использований</span>
          <span>{offer.usedCount}</span>
        </div>
        {terms.kind === "code" && terms.code && (
          <>
            <p>Промокод {terms.code}</p>
            <Button
              variant="soft"
              onClick={() => {
                if (!navigator.clipboard) return toast("Не удалось скопировать код");
                void navigator.clipboard.writeText(terms.code ?? "").then(
                  () => toast("Код скопирован"),
                  () => toast("Не удалось скопировать код"),
                );
              }}
            >
              Скопировать код
            </Button>
          </>
        )}
      </Card>
      {offer.allowedActions.revoke && (
        <Button full variant="secondary" onClick={revoke}>
          Отозвать
        </Button>
      )}
      <Button full disabled={!shop?.promotions} onClick={repeat}>
        Повторить
      </Button>
      {offer.batchId && <GroupRevoke store={store} batchId={offer.batchId} />}
    </>
  );
}
