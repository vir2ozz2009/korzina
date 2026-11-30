export type Release = { sha: string; version: string };
export interface ReleaseAdapter {
  withLock<T>(fn: () => Promise<T>): Promise<T>;
  assertApproval(sha: string, run: number): Promise<void>;
  current(): Promise<Release>;
  previous(): Promise<Release>;
  assertCompatible(oldSha: string, newSha: string): Promise<void>;
  prepare(sha: string): Promise<Release>;
  migrate(): Promise<void>;
  deploy(release: Release): Promise<void>;
  confirm(release: Release): Promise<void>;
  smoke(release: Release): Promise<void>;
  begin(from: Release, to: Release): Promise<void>;
  complete(from: Release, to: Release): Promise<void>;
  abort(from: Release, to: Release): Promise<void>;
}
async function switchAndVerify(adapter: ReleaseAdapter, from: Release, to: Release): Promise<void> {
  try {
    await adapter.deploy(to);
  } catch (error) {
    throw new AggregateError([error], "Результат переключения неизвестен; требуется сверка фактической версии");
  }
  try {
    await adapter.confirm(to);
  } catch (error) {
    throw new AggregateError([error], "Результат переключения неизвестен; требуется сверка фактической версии");
  }
  try {
    await adapter.smoke(to);
    await adapter.confirm(to);
  } catch (error) {
    try {
      const actual = await adapter.current();
      if (actual.version === to.version) {
        await adapter.deploy(from);
        await adapter.confirm(from);
        await adapter.smoke(from);
      } else throw new Error("Активная версия изменилась до подтверждения возврата");
    } catch (recovery) {
      throw new AggregateError([error, recovery], "Выпуск не подтверждён; состояние возврата необходимо проверить");
    }
    throw error;
  }
}

export async function promote(adapter: ReleaseAdapter, sha: string, run: number): Promise<void> {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isSafeInteger(run) || run < 1) throw new Error("Неверный кандидат");
  await adapter.withLock(async () => {
    await adapter.assertApproval(sha, run);
    const current = await adapter.current();
    if (current.sha === sha) {
      await adapter.smoke(current);
      return;
    }
    await adapter.assertCompatible(current.sha, sha);
    const candidate = await adapter.prepare(sha);
    if (candidate.sha !== sha || !candidate.version) throw new Error("Сборка не соответствует кандидату");
    await adapter.begin(current, candidate);
    try {
      await adapter.migrate();
      await switchAndVerify(adapter, current, candidate);
    } catch (error) {
      if (!(error instanceof AggregateError)) await adapter.abort(current, candidate);
      throw error;
    }
    await adapter.complete(current, candidate);
  });
}

export async function rollback(adapter: ReleaseAdapter, fromSha: string, targetSha: string): Promise<void> {
  if (!/^[a-f0-9]{40}$/.test(fromSha) || !/^[a-f0-9]{40}$/.test(targetSha) || fromSha === targetSha)
    throw new Error("Нужны разные исходная и возвращаемая ревизии");
  await adapter.withLock(async () => {
    const current = await adapter.current();
    const previous = await adapter.previous();
    if (current.sha === targetSha && previous.sha === fromSha) {
      await adapter.smoke(current);
      return;
    }
    if (current.sha !== fromSha || previous.sha !== targetSha || current.version === previous.version)
      throw new Error("Указанные ревизии не совпадают с текущей и предыдущей");
    await adapter.assertCompatible(previous.sha, current.sha);
    await adapter.begin(current, previous);
    try {
      await switchAndVerify(adapter, current, previous);
    } catch (error) {
      if (!(error instanceof AggregateError)) await adapter.abort(current, previous);
      throw error;
    }
    await adapter.complete(current, previous);
  });
}
