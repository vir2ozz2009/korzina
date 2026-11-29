export function offerValidity({
  currency,
  discountType,
  value,
  percent,
  fixed,
  minimum,
  cap,
  capMinor,
  scope,
  ids,
  throughDate,
  today,
}: {
  currency?: string;
  discountType: "percent" | "fixed";
  value: string;
  percent: number;
  fixed: number | undefined;
  minimum: number | undefined;
  cap: string;
  capMinor: number | undefined;
  scope: string;
  ids: string[];
  throughDate: string | null;
  today: string;
}) {
  return (
    !!currency &&
    (discountType === "percent"
      ? /^\d+(?:[.,]\d{1,2})?$/u.test(value) && percent > 0 && percent <= 10_000
      : !!fixed && fixed <= 1_000_000_000) &&
    minimum !== undefined &&
    minimum <= 1_000_000_000 &&
    (discountType !== "percent" || !cap || (!!capMinor && capMinor <= 1_000_000_000)) &&
    (scope === "all" || (ids.length > 0 && ids.length <= 50)) &&
    (throughDate === null || throughDate >= today)
  );
}
