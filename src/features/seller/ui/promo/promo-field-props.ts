import type { PromoTerms } from "../../../../shared/contracts/promo";
import type { PromoCatalog } from "./api";
export type PromoFieldProps = {
  sheet: string;
  setSheet: (v: string) => void;
  draft: PromoTerms;
  setDraft: (v: PromoTerms | ((p: PromoTerms) => PromoTerms)) => void;
  set: (v: PromoTerms) => void;
  currency: string;
  catalog?: PromoCatalog;
  zone: string;
  requiredMinimum: boolean;
};
