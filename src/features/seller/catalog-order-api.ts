import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { SellerProductOrderInput, SellerProductOrderResult } from "../../shared/contracts/seller-product-order";
import { HttpError } from "../../shared/http-error";
import { useCatalogCommand } from "./catalog-api";

export function useProductOrderCommand(
  store: string,
  onApplied?: (ids: string[]) => void,
  onConflict?: (ids: string[]) => void,
) {
  const command = useCatalogCommand<SellerProductOrderResult>(store);
  const client = useQueryClient();
  const [pending, setPending] = useState<SellerProductOrderInput>();
  const [unknown, setUnknown] = useState(false);
  const [notice, setNotice] = useState("");
  const sending = useRef(false);
  async function send(input: SellerProductOrderInput) {
    if (sending.current) return;
    sending.current = true;
    setPending(input);
    setNotice("");
    try {
      const result = await command.mutateAsync({ path: "/product-order", input });
      setPending(undefined);
      setUnknown(false);
      onApplied?.(result.applied);
    } catch (error) {
      const uncertain = !(error instanceof HttpError) || error.status >= 500;
      setUnknown(uncertain);
      if (error instanceof HttpError && [401, 403].includes(error.status)) {
        setPending(undefined);
        await client.invalidateQueries({ queryKey: ["seller-catalog", store, "access"] });
      } else if (error instanceof HttpError && error.code === "VERSION_CONFLICT") {
        setPending(undefined);
        await client.resetQueries({ queryKey: ["seller-catalog", store, "products"] });
        const ids = (error.details as { existingIds?: string[] } | undefined)?.existingIds;
        onConflict?.(ids ?? []);
        setNotice("Порядок изменился, проверьте");
      } else setNotice("Не удалось сохранить порядок");
    } finally {
      sending.current = false;
    }
  }
  return {
    send,
    retry: () => pending && void send(pending),
    clear: () => {
      if (!sending.current && !unknown) {
        setPending(undefined);
        setNotice("");
      }
    },
    pending,
    busy: command.isPending,
    locked: command.isPending || unknown,
    unknown,
    notice,
  };
}
