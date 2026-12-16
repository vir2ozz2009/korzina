import { promoStatuses } from "../../shared/contracts/promo";
import { validatedPromo } from "../../shared/promo/validate";
import { seed } from "./seed";
import type { Example } from "./storage";

const integer = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Supported writes change only these fields. Invalid persisted snapshots are
// replaced atomically; they are never partially read or used to load remote media.
export function validateData(v: Example): boolean {
  try {
    const initial = seed(v.startedAt, v.format);
    if (
      !Array.isArray(v.products) ||
      v.products.length !== initial.products.length ||
      !Array.isArray(v.orders) ||
      v.orders.length !== initial.orders.length ||
      !Array.isArray(v.offers)
    )
      return false;
    for (const [i, p] of v.products.entries()) {
      const baseline = initial.products[i];
      const { variants, revision, madeToOrder, ...fields } = p;
      const { variants: before, revision: _revision, madeToOrder: _mode, ...original } = baseline;
      if (madeToOrder !== undefined && typeof madeToOrder !== "boolean") return false;
      if (!integer(revision) || !equal(fields, original) || variants.length !== before.length) return false;
      for (const [j, variant] of variants.entries()) {
        const { priceMinor, guideMinor, stock, stockRevision, waitingCount, ...rest } = variant;
        const {
          priceMinor: _price,
          guideMinor: _guide,
          waitingCount: _waiting,
          stock: _stock,
          stockRevision: _stockRevision,
          ...old
        } = before[j];
        if (
          (guideMinor != null && (!integer(guideMinor) || !guideMinor)) ||
          (waitingCount !== undefined && !integer(waitingCount))
        )
          return false;
        if (!integer(priceMinor) || (stock !== null && !integer(stock)) || !integer(stockRevision) || !equal(rest, old))
          return false;
      }
    }
    for (const [i, order] of v.orders.entries()) {
      const { stage, packed, events, revision, readyForPickup, createdAt, time, ...rest } = order;
      const {
        stage: _stage,
        packed: _packed,
        events: _events,
        revision: _revision,
        readyForPickup: _ready,
        createdAt: _created,
        time: _time,
        ...before
      } = initial.orders[i];
      if (
        !integer(createdAt) ||
        !time ||
        !/^\d{4}-\d{2}-\d{2}$/u.test(time.date) ||
        (time.slotId !== undefined &&
          (typeof time.slotId !== "string" || !/^\d{2}:\d{2}-\d{2}:\d{2}$/u.test(time.slotId))) ||
        !equal(rest, before) ||
        !integer(revision) ||
        !["placed", "accepted", "ready", "completed", "cancelled"].includes(stage) ||
        typeof readyForPickup !== "boolean" ||
        !Array.isArray(packed) ||
        packed.some((id) => !order.lines.some((l) => (l.lineId ?? l.variantId) === id)) ||
        !Array.isArray(events) ||
        events.some((e) => !integer(e.id) || !integer(e.createdAt) || typeof e.event !== "string")
      )
        return false;
    }
    return v.offers.every(
      (o) =>
        typeof o.id === "string" &&
        integer(o.revision) &&
        promoStatuses.includes(o.status) &&
        !!validatedPromo(o.terms) &&
        !o.used &&
        !o.orders &&
        !o.savingsMinor,
    );
  } catch {
    return false;
  }
}
