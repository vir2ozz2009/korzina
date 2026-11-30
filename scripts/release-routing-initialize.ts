import type { Release } from "./release-control.ts";
import { installRouting, type RoutingRollout } from "./release-routing-rollout.ts";
import type { ReleaseState } from "./release-state.ts";

export async function initializeRouting(d: {
  approved: boolean;
  sha: string;
  state: ReleaseState;
  current(): Promise<Release>;
  adapter: RoutingRollout;
  verifyReady(): Promise<void>;
  verifyInstalled(): Promise<void>;
  smokeConsole(release: Release): Promise<void>;
}): Promise<void> {
  if (!d.approved) throw new Error("Первое включение маршрутов отдельно не согласовано");
  const saved = await d.state.read();
  const actual = await d.current();
  if (actual.sha !== d.sha || actual.sha !== saved.current.sha || actual.version !== saved.current.version)
    throw new Error("Начальная версия не совпадает с одобренной");
  await d.verifyReady();
  await d.smokeConsole(actual);
  await installRouting(d.adapter);
  await d.verifyInstalled();
  await d.smokeConsole(actual);
}
