let epoch = 0;
const listeners = new Set<() => void>();

export function buyerSessionEpoch() {
  return epoch;
}

export function subscribeBuyerSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function advanceBuyerSessionEpoch() {
  epoch++;
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("korzina:reviews:buyer:")) sessionStorage.removeItem(key);
  } catch {}
  for (const listener of listeners) listener();
}
