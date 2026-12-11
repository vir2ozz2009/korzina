import { decodeCashbackJson } from "../cashback/encoding";
import type { ReservedOrder } from "./order-reservation";

// Older snapshots predate the required photo field. Preserve the historical
// photo (including explicit absence) and never rewrite the stored snapshot.
export function orderSnapshot(value: string): ReservedOrder {
  const saved = decodeCashbackJson<ReservedOrder>(value);
  return { ...saved, lines: saved.lines.map((line) => ({ ...line, image: line.image ?? null })) };
}
