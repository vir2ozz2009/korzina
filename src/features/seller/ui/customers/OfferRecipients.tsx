import { Card } from "../../../../ui/Card";
import { OfferNotification } from "./OfferNotification";
import type { PersonalOfferFormProps } from "./offer-types";
export function OfferRecipients({
  store,
  id,
  batch,
  recipientName,
  notifyTelegram,
  setNotifyTelegram,
}: Pick<PersonalOfferFormProps, "store" | "id" | "batch" | "recipientName"> & {
  notifyTelegram: boolean;
  setNotifyTelegram: (value: boolean) => void;
}) {
  return (
    <>
      <Card>
        <p className="text-small text-muted-foreground">Получатель</p>
        <p className="font-medium">{batch ? `${batch.total} покупателей` : (recipientName ?? "Покупатель")}</p>
      </Card>
      <OfferNotification
        store={store}
        selection={batch?.selection ?? { type: "ids", ids: [id] }}
        notify={notifyTelegram}
        onChange={setNotifyTelegram}
      />
    </>
  );
}
