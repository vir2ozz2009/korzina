import { useQuery } from "@tanstack/react-query";
import type { PersonalOfferInput } from "../../../../shared/contracts/personal-offer";
import { Button } from "../../../../ui/Button";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
import type { BatchSelection } from "../../personal-batch-api";
import { PersonalExample } from "./PersonalExample";

export function GroupPersonalExample({
  store,
  draft,
  selection,
  catalog,
  back,
  onPickerOpenChange,
}: {
  store: string;
  draft: PersonalOfferInput;
  selection: BatchSelection;
  catalog: { currency: string; variants: { id: string; name: string; productName: string; priceMinor?: number }[] };
  back: () => void;
  onPickerOpenChange?: (open: boolean) => void;
}) {
  const sample = useQuery({
    queryKey: ["seller-personal-offers", store, "example-recipient", selection],
    retry: false,
    queryFn: async ({ signal }): Promise<{ recipient: { id: string; displayName: string } | null }> =>
      (
        await sellerHttp(sellerCustomerUrl(store, "personal-offers/example-recipient"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selection }),
          signal,
        })
      ).json(),
  });
  if (sample.isPending) return <p role="status">Выбираем получателя примера…</p>;
  if (sample.isError)
    return (
      <>
        <p role="alert">Не удалось подготовить пример. {sample.error.message}</p>
        <Button onClick={() => void sample.refetch()}>Повторить</Button>
        <Button variant="secondary" onClick={back}>
          Вернуться
        </Button>
      </>
    );
  if (!sample.data.recipient)
    return (
      <>
        <p>Нет подходящего подтверждённого получателя для примера.</p>
        <Button variant="secondary" onClick={back}>
          Вернуться
        </Button>
      </>
    );
  const recipient = sample.data.recipient;
  return (
    <PersonalExample
      store={store}
      draft={{ ...draft, recipientId: recipient.id }}
      catalog={catalog}
      back={back}
      onPickerOpenChange={onPickerOpenChange}
      groupRecipient={recipient}
    />
  );
}

export function OfferExample({
  selection,
  ...props
}: {
  selection?: BatchSelection;
  onPickerOpenChange?: (open: boolean) => void;
  store: string;
  draft: PersonalOfferInput;
  catalog: { currency: string; variants: { id: string; name: string; productName: string; priceMinor?: number }[] };
  back: () => void;
}) {
  return selection ? <GroupPersonalExample {...props} selection={selection} /> : <PersonalExample {...props} />;
}
