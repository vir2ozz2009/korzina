type Table = { name?: string };
export function assertEmptyBootstrapResources(platform: unknown, restore: unknown, buckets: unknown): void {
  const empty = (input: unknown) =>
    Array.isArray(input) &&
    (input as Table[]).every((table) => table.name === "_cf_KV" || table.name === "sqlite_sequence");
  if (
    !empty(platform) ||
    !empty(restore) ||
    !Array.isArray(buckets) ||
    buckets.length !== 4 ||
    buckets.some((objects) => !Array.isArray(objects) || objects.length !== 0)
  )
    throw new Error("Первое включение требует пустые новые D1 и R2");
}
export class BootstrapIntent {
  private readonly query: (sql: string, params?: string[]) => Promise<unknown[]>;
  constructor(query: (sql: string, params?: string[]) => Promise<unknown[]>) {
    this.query = query;
  }
  async create(sha: string, run: string): Promise<void> {
    if (!/^[a-f0-9]{40}$/.test(sha) || !/^[1-9]\d*$/.test(run)) throw new Error("Неверный исходный кандидат");
    await this.query(
      "CREATE TABLE IF NOT EXISTS release_bootstrap (id INTEGER PRIMARY KEY CHECK(id=1), sha TEXT NOT NULL, demo_run TEXT NOT NULL)",
    );
    await this.query("INSERT INTO release_bootstrap(id,sha,demo_run) VALUES(1,?,?) ON CONFLICT(id) DO NOTHING", [
      sha,
      run,
    ]);
    const rows = (await this.query("SELECT sha,demo_run FROM release_bootstrap WHERE id=1")) as Array<{
      sha?: string;
      demo_run?: string;
    }>;
    if (rows.length !== 1 || rows[0].sha !== sha || rows[0].demo_run !== run)
      throw new Error("Незавершённое первое включение принадлежит другой ревизии");
  }
}
export async function assertNoBootstrapData(
  query: (sql: string, params?: string[]) => Promise<unknown[]>,
): Promise<void> {
  const tables = (await query("SELECT name FROM sqlite_master WHERE type='table'")) as Array<{ name?: string }>;
  for (const { name } of tables) {
    if (name === "release_bootstrap" || name === "d1_migrations" || name === "_cf_KV" || name === "sqlite_sequence")
      continue;
    if (!name || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) throw new Error("Недопустимая таблица при первом включении");
    const count = (await query(`SELECT COUNT(*) AS count FROM "${name}"`)) as Array<{ count?: number }>;
    if (count.length !== 1 || count[0].count !== 0)
      throw new Error("Первая миграция остановлена: в D1 появились данные");
  }
}
