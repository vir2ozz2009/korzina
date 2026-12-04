export const compositionAttemptPrefix = "korzina:composition-attempt:";

export function clearCompositionAttempts() {
  try {
    for (const name of Object.keys(sessionStorage))
      if (name.startsWith(compositionAttemptPrefix)) sessionStorage.removeItem(name);
  } catch {
    /* Browser storage is optional. */
  }
}
