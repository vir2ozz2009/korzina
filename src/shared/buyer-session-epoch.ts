let epoch = 0;

export function buyerSessionEpoch() {
  return epoch;
}

export function advanceBuyerSessionEpoch() {
  epoch++;
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("korzina:reviews:buyer:")) sessionStorage.removeItem(key);
  } catch {}
}
