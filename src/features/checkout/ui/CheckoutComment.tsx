import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { shopKey } from "../../../shared/shop-api";
import { Card } from "../../../ui/Card";
import { TextArea } from "../../../ui/TextArea";
import { type ReceivingState, useSaveReceiving } from "../../receiving";
export function CheckoutComment({ data, disabled }: { data: ReceivingState; disabled: boolean }) {
  const client = useQueryClient(),
    save = useSaveReceiving();
  const [comment, setComment] = useState(data.receiving?.comment ?? ""),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setComment(data.receiving?.comment ?? "");
  }, [data.receiving?.comment, dirty]);
  return (
    <Card>
      <TextArea
        label="Комментарий магазину"
        maxLength={500}
        value={comment}
        disabled={disabled || save.isPending}
        onChange={(event) => {
          setDirty(true);
          setComment(event.target.value);
        }}
        onBlur={() => {
          if (comment !== (data.receiving?.comment ?? "")) {
            const current = client.getQueryData<ReceivingState>(["shop", shopKey, "receiving"]);
            save.mutate(
              { receiving: { mode: "pickup", comment }, expectedRevision: current?.revision ?? data.revision },
              { onSuccess: () => setDirty(false) },
            );
          }
        }}
      />
      {save.error && <p role="alert">{save.error.message}</p>}
    </Card>
  );
}
