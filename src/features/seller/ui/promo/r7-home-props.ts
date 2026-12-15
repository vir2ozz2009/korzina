import type { Permission } from "../../../../shared/contracts/auth";
import type { PromoOffer, PromoTerms } from "../../../../shared/contracts/promo";
export type R7HomeProps = {
  published?: PromoOffer;
  store: string;
  account: string;
  permissions: Permission[];
  allowed: boolean;
  create: (kind: PromoTerms["kind"], preset?: Partial<PromoTerms>) => void;
  price: () => void;
  personal: () => void;
};
