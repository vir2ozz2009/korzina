import type { Release } from "./release-control";

type Query = (sql: string, params?: string[]) => Promise<unknown[]>;
export class ReleaseState {
  private readonly query: Query;
  constructor(query: Query) {
    this.query = query;
  }
  private async one(sql: string, params: string[] = []): Promise<void> {
    if ((await this.query(sql, params)).length !== 1) throw new Error("Состояние выпуска изменилось или занято");
  }
  async initialize(release: Release): Promise<void> {
    await this.query(`CREATE TABLE IF NOT EXISTS release_control (
      id INTEGER PRIMARY KEY CHECK(id=1), current_sha TEXT NOT NULL, current_version TEXT NOT NULL,
      previous_sha TEXT, previous_version TEXT, pending_sha TEXT, pending_version TEXT
    )`);
    await this.query(
      "INSERT INTO release_control(id,current_sha,current_version) VALUES(1,?,?) ON CONFLICT(id) DO NOTHING RETURNING id",
      [release.sha, release.version],
    );
    const saved = await this.read();
    if (saved.current.sha !== release.sha || saved.current.version !== release.version || saved.previous !== null)
      throw new Error("Состояние выпуска не совпадает с начальной версией");
  }
  async begin(from: Release, to: Release): Promise<void> {
    await this.one(
      "UPDATE release_control SET pending_sha=?,pending_version=? WHERE id=1 AND current_sha=? AND current_version=? AND pending_sha IS NULL RETURNING id",
      [to.sha, to.version, from.sha, from.version],
    );
  }
  async complete(from: Release, to: Release): Promise<void> {
    await this.one(
      "UPDATE release_control SET previous_sha=current_sha,previous_version=current_version,current_sha=pending_sha,current_version=pending_version,pending_sha=NULL,pending_version=NULL WHERE id=1 AND current_sha=? AND current_version=? AND pending_sha=? AND pending_version=? RETURNING id",
      [from.sha, from.version, to.sha, to.version],
    );
  }
  async abort(from: Release, to: Release): Promise<void> {
    await this.one(
      "UPDATE release_control SET pending_sha=NULL,pending_version=NULL WHERE id=1 AND current_sha=? AND current_version=? AND pending_sha=? AND pending_version=? RETURNING id",
      [from.sha, from.version, to.sha, to.version],
    );
  }
  async pending(): Promise<{ from: Release; to: Release } | null> {
    const rows = (await this.query(
      "SELECT current_sha,current_version,pending_sha,pending_version FROM release_control WHERE id=1",
    )) as Array<Record<string, string | null>>;
    if (rows.length !== 1) throw new Error("Не задана стабильная версия");
    const row = rows[0];
    if (row.pending_sha === null && row.pending_version === null) return null;
    if (!row.current_sha || !row.current_version || !row.pending_sha || !row.pending_version)
      throw new Error("Повреждено состояние выпуска");
    return {
      from: { sha: row.current_sha, version: row.current_version },
      to: { sha: row.pending_sha, version: row.pending_version },
    };
  }
  async read(): Promise<{ current: Release; previous: Release | null }> {
    const rows = (await this.query(
      "SELECT current_sha,current_version,previous_sha,previous_version,pending_sha,pending_version FROM release_control WHERE id=1",
    )) as Array<Record<string, string | null>>;
    if (rows.length !== 1) throw new Error("Не задана стабильная версия");
    const row = rows[0];
    if (row.pending_sha !== null || row.pending_version !== null)
      throw new Error("Есть незавершённый выпуск; требуется сверка фактической версии");
    if (!row.current_sha || !row.current_version || (row.previous_sha === null) !== (row.previous_version === null))
      throw new Error("Повреждено состояние выпуска");
    return {
      current: { sha: row.current_sha, version: row.current_version },
      previous:
        row.previous_sha && row.previous_version ? { sha: row.previous_sha, version: row.previous_version } : null,
    };
  }
}
