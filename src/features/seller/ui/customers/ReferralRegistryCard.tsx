import { useRef, useState } from "react";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { type Offer, useRevokePersonalOffer } from "../../customer-api";

function ReferralRegistryCard({
  offer,
  currency,
  store,
  open,
}: {
  offer: Offer;
  currency: string;
  store: string;
  open: () => void;
}) {
  const revoke = useRevokePersonalOffer(store),
    [confirm, setConfirm] = useState(false),
    key = useRef(crypto.randomUUID());
  return (
    <>
      <Card className="ref-personal-offer ref-typography">
        <p className="text-small text-primary-text">За приглашение</p>
        <h2 className="text-title-2">
          <button type="button" className="w-full text-left font-bold" onClick={open}>
            Один раз · {formatMinor(offer.terms.discount.value, currency)}
          </button>
        </h2>
        <p>На товары без скидки</p>
        <p>Без срока</p>
        <p>Применится автоматически</p>
        <p className="text-caption leading-4.5 font-normal text-muted-foreground">
          {offer.recipientName} ·{" "}
          {offer.status === "active" ? "Не использовано" : offer.status === "used" ? "Использовано" : "Отозвано"}
        </p>
        {offer.status === "active" && (
          <Button full variant="secondary" onClick={() => setConfirm(true)}>
            Отозвать
          </Button>
        )}
      </Card>
      <Sheet
        open={confirm}
        title="Отозвать скидку?"
        onOpenChange={(open) => {
          if (!open && !revoke.isPending) setConfirm(false);
        }}
      >
        <p>Скидка больше не будет доступна покупателю. Статус приглашения «Награда получена» сохранится.</p>
        {revoke.error && <p role="alert">{revoke.error.message}</p>}
        <Button
          full
          loading={revoke.isPending}
          onClick={() =>
            revoke.mutate(
              { id: offer.id, revision: offer.revision, key: key.current },
              { onSuccess: () => setConfirm(false) },
            )
          }
        >
          Отозвать
        </Button>
        <Button full variant="secondary" disabled={revoke.isPending} onClick={() => setConfirm(false)}>
          Отмена
        </Button>
      </Sheet>
    </>
  );
}

export function PersonalRegistryRow(props: { offer: Offer; currency: string; store: string; open: () => void }) {
  const { offer, open } = props;
  return offer.source === "referral" ? (
    <ReferralRegistryCard {...props} />
  ) : (
    <ListItem
      title={offer.recipientName}
      subtitle={[
        offer.recipientPhone,
        offer.terms.discount.type === "percent" ? `${fromBasisPoints(offer.terms.discount.value)}%` : "Скидка",
        offer.status,
      ]
        .filter(Boolean)
        .join(" · ")}
      onClick={open}
    />
  );
}
