export const effectivePrice = (alias: string, enabled: boolean, now: number) => {
  const window = enabled
    ? `(${alias}promo_starts_at IS NULL OR ${alias}promo_starts_at<=${Math.trunc(now)})
    AND (${alias}promo_ends_at IS NULL OR ${alias}promo_ends_at>${Math.trunc(now)})`
    : `${alias}promo_starts_at IS NULL AND ${alias}promo_ends_at IS NULL`;
  return {
    price: `CASE WHEN ${window} THEN ${alias}price_minor ELSE COALESCE(${alias}old_price_minor,${alias}price_minor) END`,
    old: `CASE WHEN ${window} AND ${alias}old_price_minor>${alias}price_minor THEN ${alias}old_price_minor END`,
  };
};
