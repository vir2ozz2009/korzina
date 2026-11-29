import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { useCatalogNav } from "../catalog/navigation";
import { type PromoList, promoRequest } from "./api";
import { useListFilters } from "./filter-state";

export function usePromoListState(store: string, account: string, nav: ReturnType<typeof useCatalogNav>) {
  const { kind: savedKind, setKind, status, setStatus, offset, setOffset } = useListFilters(store, account);
  const [customerQuery, setCustomerQuery] = useState("");
  const customerId = nav.params.get("customerId");
  const kind = customerId ? "personal" : savedKind;
  const filters = {
    ...(kind && { kind }),
    ...(status && { status }),
    ...(kind === "personal" && customerQuery && { customerQuery }),
    ...(customerId && { customerId }),
    offset: String(offset),
  };
  const list = useQuery({
    queryKey: ["seller-promotions", store, account, "list", filters],
    queryFn: () => promoRequest<PromoList>(store, "", filters),
    retry: false,
  });
  return { list, kind, setKind, status, setStatus, offset, setOffset, customerQuery, setCustomerQuery, customerId };
}
