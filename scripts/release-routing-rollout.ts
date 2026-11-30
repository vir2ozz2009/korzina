export interface RoutingRollout {
  preflight(): Promise<{ complete: boolean; exclusions: string[] }>;
  verifyProtected(): Promise<void>;
  addException(pattern: string): Promise<string | null>;
  removeException(id: string): Promise<void>;
  addDns(): Promise<string | null>;
  removeDns(id: string): Promise<void>;
  addWildcard(): Promise<string | null>;
  removeWildcard(id: string): Promise<void>;
}
export async function installRouting(adapter: RoutingRollout): Promise<void> {
  const plan = await adapter.preflight();
  await adapter.verifyProtected();
  if (plan.complete) return;
  const undo: Array<() => Promise<void>> = [];
  async function verify() {
    try {
      await adapter.verifyProtected();
    } catch (error) {
      try {
        for (const remove of undo.reverse()) await remove();
        await adapter.verifyProtected();
      } catch (recovery) {
        throw new AggregateError([error, recovery], "Маршрутизация изменилась, автоматический возврат не подтверждён");
      }
      throw error;
    }
  }
  for (const pattern of plan.exclusions) {
    const id = await adapter.addException(pattern);
    if (id) undo.push(() => adapter.removeException(id));
    await verify();
  }
  const dns = await adapter.addDns();
  if (dns) undo.push(() => adapter.removeDns(dns));
  await verify();
  const wildcard = await adapter.addWildcard();
  if (wildcard) undo.push(() => adapter.removeWildcard(wildcard));
  await verify();
}
