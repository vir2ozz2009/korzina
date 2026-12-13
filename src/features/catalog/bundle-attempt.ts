import { cartCommandInput } from "../../shared/contracts/cart";
import { shopKey } from "../../shared/shop-api";
export type BundleAttempt = {
  input: Extract<import("../../shared/contracts/cart").CartCommandInput, { addItems: unknown }>;
  key: string;
  startedAt: number;
};
const key = `korzina:${shopKey}:bundle-attempt:v1`;
export function readBundleAttempt(): BundleAttempt | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const value = JSON.parse(raw);
      const parsed = cartCommandInput.safeParse(value.input);
      if (
        parsed.success &&
        "addItems" in parsed.data &&
        typeof value.key === "string" &&
        Number.isFinite(value.startedAt)
      )
        return { ...value, input: parsed.data };
      localStorage.removeItem(key);
    }
  } catch {}
  return undefined;
}
export function saveBundleAttempt(value?: BundleAttempt) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
