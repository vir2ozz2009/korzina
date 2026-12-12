import type { ReceiveCommand, ReceivingAvailability } from "../../../src/shared/contracts/receiving";
import { ApiError } from "../../../src/shared/errors";
import { currentSelection } from "./current-selection";
import {
  checkFulfillment,
  draftForMode,
  type parseSelection,
  readFulfillment,
  readReceiving,
  requireFulfillment,
  writeReceiving,
} from "./service";

export function saveReceiving(
  storage: DurableObjectStorage,
  customer: string,
  input: ReceiveCommand,
  maps = true,
  acceptPrice?: (previous: ReceivingAvailability | null, selected: ReceivingAvailability | null) => number | undefined,
) {
  return storage.transactionSync(() => {
    const { revision: storedRevision, ...storedSelection } = readReceiving(storage, customer);
    const current = { ...storedSelection, revision: storedRevision };
    if (input.expectedRevision !== current.revision)
      throw new ApiError("VERSION_CONFLICT", "Корзина изменилась. Попробуйте ещё раз.", current);
    const settings = readFulfillment(storage, maps);
    const commit = (selection: ReturnType<typeof parseSelection>, availability: ReceivingAvailability | null) => {
      const revision = current.revision + 1;
      writeReceiving(storage, customer, revision, selection);
      if (!acceptPrice) return revision;
      const prior = currentSelection(storedSelection, settings).receiving;
      return acceptPrice(prior ? checkFulfillment(settings, prior) : null, availability) ?? revision;
    };
    if ("mode" in input) {
      if (!settings[input.mode]) throw new ApiError("VALIDATION", "Способ получения недоступен");
      const receiving =
        input.mode === "pickup"
          ? (current.pickupDraft ?? { mode: "pickup" as const })
          : current.receiving?.mode === "delivery"
            ? current.receiving
            : (current.deliveryDraft ??
              currentSelection({ ...storedSelection, receiving: null, explicitMode: "delivery" }, settings).receiving);
      const selection = {
        ...storedSelection,
        explicitMode: input.mode,
        receiving,
        time: null,
        receivingUpdatedAt: Date.now(),
        pickupDraft: current.receiving?.mode === "pickup" ? current.receiving : current.pickupDraft,
        deliveryDraft: current.receiving?.mode === "delivery" ? current.receiving : current.deliveryDraft,
      };
      const availability = receiving ? checkFulfillment(settings, receiving) : null;
      return {
        ...selection,
        revision: commit(selection, availability),
        availability,
      };
    }
    const receiving = draftForMode(input.receiving, settings);
    const availability = requireFulfillment(settings, receiving, !!input.complete);
    if (current.explicitMode === receiving.mode && JSON.stringify(receiving) === JSON.stringify(current.receiving))
      return { ...current, availability };
    const time = current.receiving?.mode === receiving.mode ? current.time : null;
    const selection = {
      receiving,
      explicitMode: receiving.mode,
      savedAddresses: current.savedAddresses,
      addressesRevision: current.addressesRevision,
      time,
      receivingUpdatedAt: Date.now(),
      lastUsedAddress: current.lastUsedAddress,
      pickupDraft:
        receiving.mode === "delivery" && current.receiving?.mode === "pickup" ? current.receiving : current.pickupDraft,
      deliveryDraft:
        receiving.mode === "pickup"
          ? current.receiving?.mode === "delivery"
            ? current.receiving
            : current.deliveryDraft
          : undefined,
    };
    return { revision: commit(selection, availability), ...selection, availability };
  });
}
