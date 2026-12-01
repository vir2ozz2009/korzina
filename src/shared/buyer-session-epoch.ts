let epoch = 0;

export function buyerSessionEpoch() {
  return epoch;
}

export function advanceBuyerSessionEpoch() {
  epoch++;
}
