import { addressKey, savedAddressLimit } from "../../../src/shared/address-key";
import type { SavedAddress } from "../../../src/shared/contracts/profile";
import {
  type DeliveryAddress,
  type DeliveryTariff,
  type DetailField,
  type FulfillmentSettings,
  fulfillmentSettingsInput,
  type Receiving,
  type ReceivingAvailability,
  receivingInput,
} from "../../../src/shared/contracts/receiving";
import type { TimeChoice } from "../../../src/shared/contracts/receiving-time";
import { ApiError } from "../../../src/shared/errors";
import { pauseStatus } from "./pause";
import { preserveDeliverySource, unifiedFulfillment } from "./unified-delivery";
export function readFulfillment(storage: DurableObjectStorage, maps = true): FulfillmentSettings {
  const [row] = storage.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key='fulfillment'").toArray();
  const resolved = resolveFulfillment(row?.value, maps);
  if (row?.value && JSON.parse(row.value).delivery && JSON.parse(row.value).delivery.mode !== "text")
    storage.transactionSync(() => {
      preserveDeliverySource(storage, row.value);
      storage.sql.exec(
        "UPDATE settings SET value=? WHERE key='fulfillment' AND value=?",
        JSON.stringify(resolved),
        row.value,
      );
    });
  return resolved;
}
export function resolveFulfillment(value: string | null | undefined, maps: boolean) {
  const settings = fulfillmentSettingsInput.parse(value ? JSON.parse(value) : {});
  void maps;
  return unifiedFulfillment(settings);
}

export function publicFulfillment(settings: FulfillmentSettings, timeZone: string, now = Date.now()) {
  const delivery = settings.delivery;
  return {
    delivery: delivery
      ? {
          mode: delivery.mode,
          payee: delivery.payee,
          ...(delivery.mode === "text" && delivery.mapCenter && { mapCenter: delivery.mapCenter }),
          ...(delivery.mode === "districts" && {
            districts: delivery.districts.map(({ id, name }) => ({ id, name })),
          }),
        }
      : null,
    pickup: settings.pickup ?? null,
    requiredDetails: settings.requiredDetails,
    ...pauseStatus(settings, timeZone, now),
  };
}
type UnavailableDelivery = Extract<ReceivingAvailability, { mode: "delivery"; available: false }>;
export function checkFulfillment(settings: FulfillmentSettings, selection: Receiving): ReceivingAvailability {
  if (selection.mode === "pickup")
    return settings.pickup
      ? { mode: "pickup", available: true, pickup: settings.pickup }
      : { mode: "pickup", available: false };
  const delivery = settings.delivery;
  const unavailable = (reason: UnavailableDelivery["reason"]): UnavailableDelivery => ({
    mode: "delivery",
    available: false,
    inZone: reason === "outside" ? false : null,
    reason,
    pickup: settings.pickup ?? null,
  });
  if (!delivery) return unavailable("disabled");
  const { payee } = delivery;
  function available(
    tariff: DeliveryTariff,
    zoneId?: string,
    unverified?: true,
  ): Extract<ReceivingAvailability, { mode: "delivery"; available: true }> {
    return {
      mode: "delivery",
      available: true,
      inZone: unverified ? null : true,
      zoneId,
      payee,
      tariff: tariff.kind,
      feeMinor: tariff.kind === "fixed" ? tariff.feeMinor : tariff.kind === "free" ? 0 : null,
      unverified,
    };
  }
  const effective = unifiedFulfillment(settings).delivery;
  if (effective?.mode !== "text") return unavailable("disabled");
  return { ...available(effective.tariff), inZone: null };
}
const missingDetail: Record<DetailField, string> = {
  apartment: "Укажите квартиру.",
  entrance: "Укажите подъезд.",
  floor: "Укажите этаж.",
  intercom: "Укажите домофон.",
};
export function requireFulfillment(settings: FulfillmentSettings, receiving: Receiving, complete: boolean) {
  const result = checkFulfillment(settings, receiving);
  if (!result.available) {
    if (result.mode === "pickup") throw new ApiError("PICKUP_UNAVAILABLE", "Самовывоз недоступен", result);
    if (result.reason === "outside") throw new ApiError("OUT_OF_ZONE", "Сюда не доставляем", result);
    if (result.reason === "disabled") throw new ApiError("OUT_OF_ZONE", "Доставка недоступна", result);
    if (complete) {
      const district = result.reason === "district_required";
      throw new ApiError("VALIDATION", district ? "Выберите район." : "Уточните адрес доставки.", {
        field: district ? "districtId" : "address",
      });
    }
  }
  if (complete && receiving.mode === "delivery") {
    const field = settings.requiredDetails.find((key) => !receiving[key]);
    if (field) throw new ApiError("VALIDATION", missingDetail[field], { field });
  }
  return result;
}
type Selection = {
  selectionVersion?: 1;
  receiving: Receiving | null;
  explicitMode?: "delivery" | "pickup";
  savedAddresses: SavedAddress[];
  addressesRevision: number;
  time: TimeChoice | null;
  receivingUpdatedAt: number;
  lastUsedAddress?: DeliveryAddress;
  deliveryDraft?: DeliveryAddress;
  pickupDraft?: Extract<Receiving, { mode: "pickup" }>;
};
export const emptySelection = (): Selection => ({
  receiving: null,
  savedAddresses: [],
  addressesRevision: 0,
  time: null,
  receivingUpdatedAt: 0,
});
export function parseSelection(value: string | null | undefined): Selection {
  if (!value) return emptySelection();
  const parsed = JSON.parse(value);
  // An older draft stored just the selection inside the same cart column.
  if ("mode" in parsed)
    return { ...emptySelection(), receiving: parsed.mode === "pickup" ? null : receivingInput.parse(parsed) };
  const current = { ...emptySelection(), ...(parsed as Selection) };
  return {
    ...current,
    receiving:
      current.receiving?.mode === "pickup" && current.explicitMode !== "pickup" && current.selectionVersion !== 1
        ? null
        : current.receiving,
    savedAddresses: current.savedAddresses.map((address) => ({
      ...address,
      id: address.id ?? `legacy:${addressKey(address)}`,
      title: address.title ?? "",
    })),
  };
}

export function readReceiving(storage: DurableObjectStorage, customer: string) {
  const [row] = storage.sql
    .exec<{ revision: number; receiving: string | null }>(
      "SELECT revision,receiving FROM carts WHERE customer=?",
      customer,
    )
    .toArray();
  return { ...parseSelection(row?.receiving), revision: row?.revision ?? 0 };
}

export function writeReceiving(
  storage: DurableObjectStorage,
  customer: string,
  revision: number,
  selection: Selection,
) {
  storage.sql.exec(
    `INSERT INTO carts (customer,revision,receiving,updated_at) VALUES (?,?,?,?)
     ON CONFLICT(customer) DO UPDATE SET revision=excluded.revision,receiving=excluded.receiving,updated_at=excluded.updated_at`,
    customer,
    revision,
    JSON.stringify({ ...selection, selectionVersion: 1 }),
    Date.now(),
  );
}

export function draftForMode(selection: Receiving, settings: FulfillmentSettings): Receiving {
  if (selection.mode === "pickup") return selection;
  const { point, districtId, acceptedWithoutPoint, ...address } = selection;
  if (settings.delivery?.mode === "map")
    return { ...address, point, acceptedWithoutPoint: point ? undefined : acceptedWithoutPoint };
  if (settings.delivery?.mode === "text") return { ...address, point };
  return { ...address, districtId: settings.delivery?.mode === "districts" ? districtId : undefined };
}

export function rememberOrderedAddress(saved: SavedAddress[], receiving: DeliveryAddress) {
  const address = receiving;
  if (saved.length >= savedAddressLimit || saved.some((item) => addressKey(item) === addressKey(address))) return saved;
  return [{ ...address, id: crypto.randomUUID(), title: "" }, ...saved];
}
