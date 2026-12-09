import { weekdays } from "../src/shared/contracts/receiving-time";

const shopId = "korzina-demo-test2";
// Local-only fixture: the gateway registry and receiving schedule must describe
// the same shop clock, including when a runner is already on the following day.
export class WorkdaySetup {
  private previousSchedule: string | undefined;
  private previousZone: string | null | undefined;
  constructor(
    private storage: DurableObjectStorage,
    private platform: D1Database,
  ) {}
  async set(action: "setup" | "empty" | "restore") {
    const sql = this.storage.sql;
    if (action === "restore") {
      if (this.previousSchedule !== undefined)
        sql.exec("UPDATE settings SET value=? WHERE key='receiving_schedule'", this.previousSchedule);
      if (this.previousZone !== undefined)
        await this.platform
          .prepare("UPDATE shops SET time_zone=?,version=version+1 WHERE id=?")
          .bind(this.previousZone, shopId)
          .run();
      this.previousSchedule = undefined;
      this.previousZone = undefined;
      return;
    }
    this.previousSchedule ??= sql
      .exec<{ value: string }>("SELECT value FROM settings WHERE key='receiving_schedule'")
      .one().value;
    if (this.previousZone === undefined)
      this.previousZone =
        (
          await this.platform
            .prepare("SELECT time_zone FROM shops WHERE id=?")
            .bind(shopId)
            .first<{ time_zone: string | null }>()
        )?.time_zone ?? null;
    const offset = ((9 - new Date().getUTCHours() + 36) % 24) - 12;
    const timeZone = offset === 0 ? "Etc/UTC" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
    const pickup = {
      mode: "slots",
      days:
        action === "empty" ? {} : Object.fromEntries(weekdays.map((day) => [day, [{ start: "12:00", end: "13:00" }]])),
      preparationMinutes: 0,
    };
    sql.exec(
      "UPDATE settings SET value=? WHERE key='receiving_schedule'",
      JSON.stringify({ ...JSON.parse(this.previousSchedule), timeZone, pickup }),
    );
    await this.platform
      .prepare("UPDATE shops SET time_zone=?,version=version+1 WHERE id=?")
      .bind(timeZone, shopId)
      .run();
  }
}
