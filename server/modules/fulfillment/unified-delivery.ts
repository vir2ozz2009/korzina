import type { DeliveryTariff, FulfillmentSettings } from "../../../src/shared/contracts/receiving";

// Legacy geometry stays in the saved source; only the effective tariff is used for new purchases.
export function unifiedFulfillment(settings: FulfillmentSettings): FulfillmentSettings {
  const delivery = settings.delivery;
  if (!delivery || delivery.mode === "text") return settings;
  const tariffs =
    delivery.mode === "map"
      ? delivery.zones.map((zone) => zone.tariff)
      : delivery.districts.map((district) => district.tariff);
  const defaultTariff = delivery.mode === "map" ? delivery.defaultTariff : undefined;
  const count = new Map<string, { tariff: DeliveryTariff; count: number }>();
  for (const tariff of tariffs) {
    const key = JSON.stringify(tariff);
    const entry = count.get(key);
    count.set(key, { tariff, count: (entry?.count ?? 0) + 1 });
  }
  const amount = (tariff: DeliveryTariff) =>
    tariff.kind === "fixed" ? tariff.feeMinor : tariff.kind === "free" ? 0 : -1;
  const tariff =
    defaultTariff ??
    [...count.values()].sort((a, b) => b.count - a.count || amount(b.tariff) - amount(a.tariff))[0].tariff;
  const geometry = delivery.mode === "map" ? delivery.zones[0]?.geometry : undefined;
  const mapCenter =
    geometry?.type === "radius"
      ? geometry.center
      : geometry?.type === "polygon"
        ? {
            lat: (Math.min(...geometry.points.map((p) => p.lat)) + Math.max(...geometry.points.map((p) => p.lat))) / 2,
            lon: (Math.min(...geometry.points.map((p) => p.lon)) + Math.max(...geometry.points.map((p) => p.lon))) / 2,
          }
        : undefined;
  return { ...settings, delivery: { mode: "text", payee: delivery.payee, tariff, ...(mapCenter && { mapCenter }) } };
}

export function preserveDeliverySource(storage: DurableObjectStorage, value: string | undefined) {
  if (!value) return;
  const settings = JSON.parse(value) as FulfillmentSettings;
  if (settings.delivery && settings.delivery.mode !== "text")
    storage.sql.exec(
      "INSERT INTO settings(key,value) VALUES('fulfillment_before_unified',?) ON CONFLICT(key) DO NOTHING",
      value,
    );
}
