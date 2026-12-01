import { cartCommandInput } from "../../shared/contracts/cart";
import { shopKey } from "../../shared/shop-api";

export type CashbackAttempt = {
  input: Extract<ReturnType<typeof cartCommandInput.parse>, { cashback: unknown }>;
  key: string;
};
const storageKey = `korzina:${shopKey}:cashback:attempt`;
export function readCashbackAttempt(): CashbackAttempt | undefined {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const command = cartCommandInput.safeParse(parsed.input);
    if (typeof parsed.key === "string" && command.success && "cashback" in command.data)
      return { key: parsed.key, input: command.data };
  } catch {
    /* The current view can keep its attempt in memory. */
  }
}
export function storeCashbackAttempt(attempt?: CashbackAttempt) {
  try {
    if (attempt) sessionStorage.setItem(storageKey, JSON.stringify(attempt));
    else sessionStorage.removeItem(storageKey);
  } catch {
    /* The current view can keep its attempt in memory. */
  }
}
