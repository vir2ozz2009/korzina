import type { CashbackUnit } from "../../../src/shared/contracts/cashback";

type Run = [
  variantId: string,
  start: number,
  count: number,
  goods: number,
  spend: number,
  money: number,
  eligible: boolean,
  promotionGroup?: boolean,
  favoriteProduct?: true,
];
type PackedUnits = { encoding: "cashback-units-v1"; runs: (Run | CashbackUnit)[] };
function isCashbackUnit(value: unknown): value is CashbackUnit {
  if (!value || typeof value !== "object") return false;
  const unit = value as Partial<CashbackUnit>;
  return (
    typeof unit.id === "string" &&
    typeof unit.variantId === "string" &&
    Number.isSafeInteger(unit.unitIndex) &&
    Number.isSafeInteger(unit.goodsMinor) &&
    Number.isSafeInteger(unit.spendMinor) &&
    Number.isSafeInteger(unit.moneyMinor) &&
    typeof unit.eligible === "boolean" &&
    (unit.promotionGroup === undefined || typeof unit.promotionGroup === "boolean")
  );
}
function packUnits(units: CashbackUnit[]): PackedUnits {
  const runs: PackedUnits["runs"] = [];
  for (const unit of units) {
    if (unit.id !== `${unit.variantId}:${unit.unitIndex}`) {
      runs.push(unit);
      continue;
    }
    const previous = runs.at(-1);
    if (
      Array.isArray(previous) &&
      previous[0] === unit.variantId &&
      previous[1] + previous[2] === unit.unitIndex &&
      previous[3] === unit.goodsMinor &&
      previous[4] === unit.spendMinor &&
      previous[5] === unit.moneyMinor &&
      previous[6] === unit.eligible &&
      previous[7] === (unit.favoriteProduct || unit.promotionGroup) &&
      previous[8] === unit.favoriteProduct
    ) {
      previous[2] += 1;
    } else {
      const run: Run = [
        unit.variantId,
        unit.unitIndex,
        1,
        unit.goodsMinor,
        unit.spendMinor,
        unit.moneyMinor,
        unit.eligible,
      ];
      if (unit.favoriteProduct) run.push(true, true);
      else if (unit.promotionGroup !== undefined) run.push(unit.promotionGroup);
      runs.push(run);
    }
  }
  return { encoding: "cashback-units-v1", runs };
}

type PackedIds = { encoding: "cashback-ids-v1"; variants: string[]; runs: ([number, number, number] | string)[] };
function packIds(ids: string[]): PackedIds {
  const variants: string[] = [];
  const byVariant = new Map<string, number>();
  const runs: PackedIds["runs"] = [];
  for (const id of ids) {
    const match = /^(.*):(\d+)$/u.exec(id);
    const index = match ? Number(match[2]) : -1;
    if (!match || !Number.isSafeInteger(index) || String(index) !== match[2]) {
      runs.push(id);
      continue;
    }
    let variant = byVariant.get(match[1]);
    if (variant === undefined) {
      variant = variants.length;
      variants.push(match[1]);
      byVariant.set(match[1], variant);
    }
    const previous = runs.at(-1);
    if (Array.isArray(previous) && previous[0] === variant && previous[1] + previous[2] === index) previous[2] += 1;
    else runs.push([variant, index, 1]);
  }
  return { encoding: "cashback-ids-v1", variants, runs };
}

// Only durable JSON is compressed. The shared/API contract always contains the original explicit units.
export function encodeCashbackJson(value: unknown): string {
  return JSON.stringify(value, (key, part: unknown) => {
    if (!Array.isArray(part) || part.length <= 3) return part;
    if (key === "units" && part.every(isCashbackUnit)) return packUnits(part);
    if (["ids", "removed", "bonusReturned"].includes(key) && part.every((id) => typeof id === "string"))
      return packIds(part);
    return part;
  });
}
export function decodeCashbackJson<T>(raw: string): T {
  return JSON.parse(raw, (key, part: unknown) => {
    if (
      ["ids", "removed", "bonusReturned"].includes(key) &&
      part &&
      typeof part === "object" &&
      "encoding" in part &&
      part.encoding === "cashback-ids-v1"
    ) {
      const packed = part as PackedIds;
      return packed.runs.flatMap((run) =>
        typeof run === "string"
          ? [run]
          : Array.from({ length: run[2] }, (_, index) => `${packed.variants[run[0]]}:${run[1] + index}`),
      );
    }
    if (
      key !== "units" ||
      !part ||
      typeof part !== "object" ||
      !("encoding" in part) ||
      part.encoding !== "cashback-units-v1"
    )
      return part;
    const packed = part as PackedUnits;
    return packed.runs.flatMap((run) => {
      if (!Array.isArray(run)) return [run];
      const [variantId, start, count, goodsMinor, spendMinor, moneyMinor, eligible, promotionGroup, favoriteProduct] =
        run;
      return Array.from({ length: count }, (_, index) => ({
        id: `${variantId}:${start + index}`,
        variantId,
        unitIndex: start + index,
        goodsMinor,
        spendMinor,
        moneyMinor,
        eligible,
        ...(favoriteProduct ? { favoriteProduct } : promotionGroup !== undefined ? { promotionGroup } : {}),
      }));
    });
  }) as T;
}
