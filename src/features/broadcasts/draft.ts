import type { BroadcastInput } from "../../shared/contracts/broadcasts";
export const emptyBroadcast = (): BroadcastInput => ({ title: "", text: "", photoId: null, productId: null });
// Private session memory only. No draft, keys or recipient information in browser storage.
let session = "";
let draft = emptyBroadcast();
let preset: BroadcastInput | undefined;
export function broadcastSession(identity: string) {
  if (session !== identity) {
    session = identity;
    draft = emptyBroadcast();
    preset = undefined;
    attempt = undefined;
  }
}
export function clearBroadcastSession() {
  session = "";
  draft = emptyBroadcast();
  preset = undefined;
  attempt = undefined;
}
export function readBroadcastDraft() {
  return draft;
}
export function writeBroadcastDraft(next: BroadcastInput) {
  draft = next;
}
export function prepareBroadcast(identity: string, input: BroadcastInput) {
  broadcastSession(identity);
  preset = input;
}
export function readBroadcastPreset() {
  return preset;
}
export function consumeBroadcastPreset(value: BroadcastInput | undefined) {
  if (preset === value) preset = undefined;
}

export type BroadcastAttempt = { signature: string; key: string; input: BroadcastInput };
let attempt: BroadcastAttempt | undefined;
export function readBroadcastAttempt() {
  return attempt;
}
export function writeBroadcastAttempt(value: BroadcastAttempt | undefined) {
  attempt = value;
}
