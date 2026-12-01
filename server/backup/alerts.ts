import type { AuthSecrets } from "../auth/config";
import { allObjects, backupRoot } from "./media";
import { previousUtcDay, type Usage } from "./usage";

type Storage = { get(key: string): Promise<string | undefined>; put(key: string, value: string): Promise<void> };
const freshness = 26 * 3600000;
export class BackupAlerts {
  constructor(
    private readonly env: Env & AuthSecrets,
    private readonly storage: Storage,
  ) {}
  private async send(kind: string, identity: string, text: string) {
    const ids = [
      ...new Set((this.env.PLATFORM_ADMIN_TELEGRAM_IDS ?? "").split(/[,\s]+/).filter((id) => /^\d+$/.test(id))),
    ];
    if (!this.env.PLATFORM_BOT_TOKEN || !ids.length) throw new Error("Platform alerts not configured");
    let failed = false;
    for (const chat_id of ids) {
      const key = `backup-alert:${kind}:${chat_id}`;
      if ((await this.storage.get(key)) === identity) continue;
      try {
        const response = await fetch(`https://api.telegram.org/bot${this.env.PLATFORM_BOT_TOKEN}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ chat_id, text }),
        });
        const result = (await response.json()) as { ok?: boolean };
        if (!response.ok || result.ok !== true) throw new Error("Telegram delivery failed");
        await this.storage.put(key, identity);
      } catch {
        failed = true;
      }
    }
    if (failed) throw new Error("Platform alert delivery failed");
  }
  async backup(time: number, failed = false) {
    let latest = Number((await this.storage.get("backup-last-completed")) ?? "0");
    let unavailable = false;
    try {
      const objects = await allObjects(this.env.BACKUPS, `${backupRoot}runs/`);
      latest = 0;
      for (const object of objects) {
        const stamp = object.key.slice(`${backupRoot}runs/`.length).replace(/\.json$/, "");
        const parsed = Date.parse(stamp);
        if (Number.isFinite(parsed) && parsed <= time) latest = Math.max(latest, parsed);
      }
      await this.storage.put("backup-last-completed", String(latest));
    } catch {
      unavailable = true;
    }
    let pending = await this.storage.get("backup-pending-failure");
    if (failed && !pending) {
      pending = String(latest);
      await this.storage.put("backup-pending-failure", pending);
    }
    if (pending) {
      await this.send(
        "backup",
        pending,
        "Копия Korzina: ночное резервное копирование завершилось с ошибкой. Проверьте состояние копий.",
      );
      await this.storage.put("backup-pending-failure", "");
      return;
    }
    if (!failed && !unavailable && latest && time - latest <= freshness) return;
    const text = unavailable
      ? "Копия Korzina: не удалось проверить свежесть копий. Проверьте доступность хранилища резервных копий."
      : "Копия Korzina: нет завершённой копии за последние 26 часов. Проверьте ночное резервное копирование.";
    // Failure and stale-copy checks describe one incident until a newer completed copy exists.
    await this.send("backup", String(latest), text);
  }
  async usage(usage: Usage) {
    const limits = [
      ["Workers", usage.workers, 100000, "запросов"],
      ["DO SQLite", usage.doSqlite, 5e9, "байт"],
      ["D1", usage.d1, 5e9, "байт"],
      ["R2 Standard", usage.r2, 10e9, "байт"],
    ] as const;
    const warnings = limits
      .filter(([, used, limit]) => used >= limit / 2)
      .map(([name, used, limit, unit]) => `${name}: ${used} / ${limit} ${unit} (${Math.round((100 * used) / limit)}%)`);
    if (warnings.length)
      await this.send(
        "usage",
        usage.day,
        `Korzina: расход аккаунта за ${usage.day} UTC (хранилище: последние замеры ресурсов).\n${warnings.join("\n")}`,
      );
  }
  async usageUnavailable(now: Date) {
    await this.send(
      "analytics",
      previousUtcDay(now).toISOString().slice(0, 10),
      "Korzina: не удалось проверить расход аккаунта. Проверьте CLOUDFLARE_ANALYTICS_TOKEN (Account Analytics Read) и доступность аналитики.",
    );
  }
}
