export async function scheduleSaleDeadline(storage: DurableObjectStorage, deadline: number | null) {
  if (deadline === null) return;
  const current = await storage.getAlarm();
  if (current === null || current > deadline) await storage.setAlarm(deadline);
}
