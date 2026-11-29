import { type ComponentProps, useRef } from "react";
import { useRetryPersonalBatch } from "../../personal-batch-api";
import { BatchResultView } from "./BatchResultView";
export function OfferBatchResult({
  store,
  result,
  close,
  busyChanged,
}: Pick<ComponentProps<typeof BatchResultView>, "store" | "result" | "close"> & {
  busyChanged: (busy: boolean) => void;
}) {
  const retry = useRetryPersonalBatch(store);
  const key = useRef(crypto.randomUUID());
  return (
    <BatchResultView
      store={store}
      result={retry.data ?? result}
      retrying={retry.isPending}
      error={retry.error?.message}
      retry={() => {
        busyChanged(true);
        retry.mutate(
          { id: result.id, key: key.current },
          {
            onSuccess: () => {
              key.current = crypto.randomUUID();
            },
            onSettled: () => busyChanged(false),
          },
        );
      }}
      close={close}
    />
  );
}
