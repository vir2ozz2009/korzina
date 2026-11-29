import type { Dispatch, SetStateAction } from "react";
import type { useCatalogNav } from "../catalog/navigation";
import { PromoList } from "./PromoList";
import type { PromoPicker } from "./PromoPicker";
import type { usePromoListState } from "./usePromoListState";

export function PromoListSection({
  state,
  currency,
  nav,
  setChooser,
  openProduct,
}: {
  state: ReturnType<typeof usePromoListState>;
  currency: string;
  nav: ReturnType<typeof useCatalogNav>;
  setChooser: Dispatch<SetStateAction<Parameters<typeof PromoPicker>[0]["step"]>>;
  openProduct: (id: string, variant?: string) => void;
}) {
  const { list, kind, status, offset, setKind, setStatus, setOffset, customerQuery, setCustomerQuery, customerId } =
    state;
  return (
    <PromoList
      data={list.data}
      {...{ kind, status, offset, currency, setStatus, setOffset, customerQuery, openProduct }}
      setKind={(value) => {
        setKind(value);
        if (customerId) nav.open("/seller/promotions", undefined, true);
      }}
      customerFiltered={!!customerId}
      clearCustomer={() => {
        setKind("personal");
        nav.open("/seller/promotions", undefined, true);
      }}
      searchCustomer={(value) => {
        setCustomerQuery(value);
        setOffset(0);
      }}
      create={() => setChooser("goals")}
      openPersonal={() => {
        setKind("personal");
        setOffset(0);
      }}
      openPersonalOffer={(id) => nav.openCustomer(`/seller/personal-offers/${encodeURIComponent(id)}`)}
      open={(id) => nav.open(`/seller/promotions/${id}`, { back: nav.location.href })}
    />
  );
}
