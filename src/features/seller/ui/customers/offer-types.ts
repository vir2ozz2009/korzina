import type { PromoTerms } from "../../../../shared/contracts/promo";
import type { BatchSelection } from "../../personal-batch-api";
export type PersonalOfferFormProps = {
  store: string;
  id: string;
  timeZone?: string;
  permanent?: { id: string; revision: number; label: string };
  initial?: { goal: "next" | "permanent"; terms: PromoTerms; currency: string };
  recipientName?: string;
  batch?: { selection: BatchSelection; total: number; eligible: number };
  close: () => void;
  onIssued?: () => void;
  visible?: boolean;
  onBack?: () => void;
};
