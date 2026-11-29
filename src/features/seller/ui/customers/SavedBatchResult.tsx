import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../../../ui/Button";
import { Sheet } from "../../../../ui/Sheet";
import { sellerCustomerUrl } from "../../customer-api";
import { sellerHttp } from "../../http";
import type { BatchResult } from "../../personal-batch-api";
import { OfferBatchResult } from "./OfferBatchResult";

export function SavedBatchResult({ store, id, close }: { store: string; id: string; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["seller-personal-offers", store, "batch-result", id],
    retry: false,
    queryFn: async ({ signal }): Promise<BatchResult> =>
      (
        await sellerHttp(sellerCustomerUrl(store, `personal-offers/batches/${encodeURIComponent(id)}`), {
          signal,
          cache: "no-store",
        })
      ).json(),
  });
  return (
    <Sheet
      open
      title="Результат выдачи"
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      {query.isPending && <p role="status">Загружаем результат…</p>}
      {query.isError && (
        <p role="alert">
          Не удалось загрузить результат.{" "}
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {query.data && <OfferBatchResult store={store} result={query.data} close={close} busyChanged={setBusy} />}
    </Sheet>
  );
}
