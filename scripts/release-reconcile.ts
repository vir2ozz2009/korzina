import type { Release } from "./release-control.ts";
import type { ReleaseState } from "./release-state.ts";

export async function reconcileRelease(d: {
  state: ReleaseState;
  fromSha: string;
  targetSha: string;
  current(): Promise<Release>;
  smoke(release: Release): Promise<void>;
}): Promise<void> {
  const pending = await d.state.pending();
  const actual = await d.current();
  if (!pending) {
    const saved = await d.state.read();
    if (
      ![d.fromSha, d.targetSha].includes(saved.current.sha) ||
      saved.current.sha !== actual.sha ||
      saved.current.version !== actual.version
    )
      throw new Error("Нет соответствующего незавершённого выпуска");
    await d.smoke(actual);
    return;
  }
  const { from, to } = pending;
  if (
    from.sha !== d.fromSha ||
    to.sha !== d.targetSha ||
    ![from, to].some((v) => v.sha === actual.sha && v.version === actual.version)
  )
    throw new Error("Фактическая версия не совпадает с незавершённой операцией");
  await d.smoke(actual);
  const checked = await d.current();
  if (checked.sha !== actual.sha || checked.version !== actual.version)
    throw new Error("Версия изменилась во время сверки");
  if (actual.version === to.version) await d.state.complete(from, to);
  else await d.state.abort(from, to);
}
