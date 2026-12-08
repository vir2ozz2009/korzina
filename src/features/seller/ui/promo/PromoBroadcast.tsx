import type { Permission } from "../../../../shared/contracts/auth";
import type { PromoOffer } from "../../../../shared/contracts/promo";
import { BroadcastEntry, BroadcastPromotionEntry } from "../../../broadcasts";
import { useCatalogNav } from "../catalog/navigation";
export function PromoBroadcast({
  store,
  account,
  permissions,
  offer,
  currency = "RUB",
}: {
  store: string;
  account: string;
  permissions: Permission[];
  offer?: PromoOffer;
  currency?: string;
}) {
  const nav = useCatalogNav(store);
  if (!permissions.includes("publish")) return null;
  const open = () => nav.open("/seller/promotions/broadcasts");
  return offer ? (
    <BroadcastPromotionEntry {...{ offer, currency, open }} identity={`${store}:${account}`} />
  ) : (
    <BroadcastEntry open={open} />
  );
}
