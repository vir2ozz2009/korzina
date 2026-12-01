import { cashbackTerms } from "../../shared/contracts/cashback";
import type { ProgramCommand } from "./seller-api";

export type PendingProgramCommand = { key: string; input: ProgramCommand };
export const programRecoveryKey = (store: string, account: string) => `korzina:cashback-command:${store}:${account}`;
export function readPendingProgramCommand(key: string): PendingProgramCommand | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as PendingProgramCommand | null;
    if (
      !value ||
      typeof value.key !== "string" ||
      !value.input ||
      !["save", "publish", "pause", "resume"].includes(value.input.action) ||
      !Number.isSafeInteger(value.input.expectedRevision) ||
      value.input.expectedRevision < 0
    )
      return;
    if (
      (value.input.action === "save" || value.input.action === "publish") &&
      !cashbackTerms.safeParse(value.input.terms).success
    )
      return;
    return value;
  } catch {
    return;
  }
}
export function storePendingProgramCommand(key: string, value?: PendingProgramCommand) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    /* The in-memory key still protects retries when browser storage is unavailable. */
  }
}
