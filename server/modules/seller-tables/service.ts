import type {
  TableApply,
  TableChange,
  TableIssue,
  TablePreview,
  TableRow,
} from "../../../src/shared/contracts/seller-tables";
import { ApiError } from "../../../src/shared/errors";
import { digest } from "../../auth/tokens";
import type { CommandIdentity } from "../../middleware/idempotency";
import { executeCommand } from "../../shop/commands";
import type { ShopEnv } from "../../shop/env";
import { buildPlan, planExpectation } from "./plan";
import { day } from "./products-export";
import { parseRows, rowSignature } from "./validation";
import { readWorkbook } from "./workbook";
import { writePlan } from "./write";

function historyChange(change: TableChange) {
  const safe = (value: unknown) => (typeof value === "string" ? value.replace(/https?:\/\/\S+/giu, "[ссылка]") : value);
  return Object.fromEntries(Object.entries(change).map(([key, value]) => [key, safe(value)]));
}
type Preview = {
  id: string;
  base: string;
  actor: string;
  fingerprint: string;
  expires_at: number;
  warnings: string;
  issues: string;
  version: string;
  groups: string;
  result: string | null;
  command_key: string | null;
  command_body: string | null;
};
const previewFields =
  "id,base,actor,fingerprint,expires_at,warnings,issues,version,groups,result,command_key,command_body";
function load(storage: DurableObjectStorage, actor: string, id: string) {
  const saved = storage.sql
    .exec<Preview>(`SELECT ${previewFields} FROM table_previews WHERE id=? AND actor=?`, id, actor)
    .toArray()[0];
  if (!saved) throw new ApiError("NOT_FOUND", "Предпросмотр недоступен");
  if (saved.expires_at <= Date.now()) throw new ApiError("VERSION_CONFLICT", "Проверьте файл ещё раз");
  return saved;
}
function inputRows(storage: DurableObjectStorage, id: string) {
  return storage.sql
    .exec<{ data: string; row: number; expectation: string }>(
      "SELECT row,data,expectation FROM table_preview_rows WHERE preview=? ORDER BY row",
      id,
    )
    .toArray();
}
function readPlan(storage: DurableObjectStorage, saved: Preview) {
  const records = inputRows(storage, saved.id);
  const rows = records.map((r) => JSON.parse(r.data) as TableRow);
  const base = storage.sql
    .exec<{ fingerprint: string | null; expires_at: number }>(
      "SELECT fingerprint,expires_at FROM table_bases WHERE id=?",
      saved.base,
    )
    .one();
  if (base.expires_at <= Date.now()) throw new ApiError("VERSION_CONFLICT", "Скачайте свежие товары");
  if (base.fingerprint && base.fingerprint !== saved.fingerprint)
    throw new ApiError("VERSION_CONFLICT", "Этот файл уже применён. Скачайте свежие товары");
  const plan = buildPlan(storage, saved.base, base.fingerprint ? [] : rows, JSON.parse(saved.issues) as TableIssue[]);
  plan.empty = records.length === 0;
  return { plan, records };
}
function view(saved: Preview, plan: ReturnType<typeof buildPlan>): TablePreview {
  return {
    empty: plan.empty,
    id: saved.id,
    version: saved.version,
    expiresAt: saved.expires_at,
    added: plan.added,
    changed: plan.changed,
    changes: plan.changes,
    groups: plan.groups,
    warnings: [...(JSON.parse(saved.warnings) as TableIssue[]), ...plan.warnings],
    errors: plan.errors,
  };
}
export function previewResult(storage: DurableObjectStorage, actor: string, id: string, refresh = false): TablePreview {
  return storage.transactionSync(() => {
    const saved = load(storage, actor, id);
    if (saved.result)
      return {
        id,
        version: saved.version,
        expiresAt: saved.expires_at,
        added: 0,
        changed: 0,
        changes: [],
        groups: [],
        warnings: [],
        errors: [],
        result: JSON.parse(saved.result),
      };
    const { plan, records } = readPlan(storage, saved);
    if (
      refresh ||
      saved.groups !== JSON.stringify([...plan.resolver.resolved.values()]) ||
      records.some((r) => r.expectation !== planExpectation(plan, r.row))
    ) {
      saved.version = crypto.randomUUID();
      storage.sql.exec(
        "UPDATE table_previews SET version=?,groups=? WHERE id=?",
        saved.version,
        JSON.stringify([...plan.resolver.resolved.values()]),
        id,
      );
      for (const row of records)
        storage.sql.exec(
          "UPDATE table_preview_rows SET expectation=? WHERE preview=? AND row=?",
          planExpectation(plan, row.row),
          id,
          row.row,
        );
    }
    return view(saved, plan);
  });
}
export async function uploadProducts(env: ShopEnv["Bindings"], actor: string, bytes: Uint8Array) {
  const { metadata, rows: input, warnings, errors: fileErrors } = await readWorkbook(bytes);
  const [format, base, shop, currency, created, expires] = metadata;
  const original = env.storage.sql
    .exec<{ created_at: number; expires_at: number; currency: string }>(
      "SELECT created_at,expires_at,currency FROM table_bases WHERE id=?",
      base ?? "",
    )
    .toArray()[0];
  if (
    format !== "SELL-TABLES-1" ||
    !original ||
    shop !== env.shop.id ||
    original.currency !== currency ||
    String(original.created_at) !== created ||
    String(original.expires_at) !== expires
  )
    throw new ApiError(
      "VALIDATION",
      "Файл другого магазина или изменены отметки Korzina. Скачайте товары этого магазина",
    );
  if (original.expires_at <= Date.now()) throw new ApiError("VERSION_CONFLICT", "Скачайте свежие товары");
  const currentCurrency = env.storage.sql
    .exec<{ currency: string }>("SELECT currency FROM catalog_state WHERE id=1")
    .one().currency;
  if (currentCurrency !== currency) throw new ApiError("VERSION_CONFLICT", "Валюта изменилась. Скачайте свежие товары");
  const { rows, errors } = parseRows(input, currency);
  const fingerprint = await digest(JSON.stringify(rows.map(rowSignature).sort()));
  const id = crypto.randomUUID();
  env.storage.transactionSync(() => {
    env.storage.sql.exec(
      "INSERT INTO table_previews(id,base,actor,fingerprint,expires_at,warnings,issues,version) VALUES(?,?,?,?,?,?,?,?)",
      id,
      base,
      actor,
      fingerprint,
      Date.now() + day,
      JSON.stringify(warnings),
      JSON.stringify([...fileErrors, ...errors]),
      crypto.randomUUID(),
    );
    for (const row of rows)
      env.storage.sql.exec(
        "INSERT INTO table_preview_rows(preview,row,data) VALUES(?,?,?)",
        id,
        row.row,
        JSON.stringify(row),
      );
  });
  return previewResult(env.storage, actor, id, true);
}
export function applyProducts(env: ShopEnv["Bindings"], actor: string, input: TableApply, identity: CommandIdentity) {
  const { storage } = env;
  const outcome = storage.transactionSync(() => {
    const saved = load(storage, actor, input.id),
      body = JSON.stringify(input);
    const previous = storage.sql
      .exec<{ command_body: string }>(
        "SELECT command_body FROM table_previews WHERE actor=? AND command_key=?",
        actor,
        identity.key,
      )
      .toArray()[0];
    if (previous && previous.command_body !== body)
      throw new ApiError("IDEMPOTENCY_CONFLICT", "Ключ уже использован с другим запросом");
    if (saved.result) {
      if (saved.command_key === identity.key && saved.command_body !== body)
        throw new ApiError("IDEMPOTENCY_CONFLICT", "Ключ уже использован с другим запросом");
      return previewResult(storage, actor, input.id);
    }
    const { plan, records } = readPlan(storage, saved);
    if (
      saved.version !== input.version ||
      saved.groups !== JSON.stringify([...plan.resolver.resolved.values()]) ||
      records.some((r) => r.expectation !== planExpectation(plan, r.row))
    ) {
      const fresh = previewResult(storage, actor, input.id, true);
      return { refresh: fresh };
    }
    if (plan.errors.length) throw new ApiError("VALIDATION", "Исправьте ошибки в файле");
    if (!plan.added && !plan.changed) return view(saved, plan);
    const result = executeCommand(storage, env.db, `seller:tables:${actor}`, identity, () => {
      const { result, applied } = writePlan(storage, plan, input.choice);
      if (result.added || result.changed) {
        storage.sql.exec(
          "INSERT INTO table_import_history(id,actor,created_at,added,changed) VALUES(?,?,?,?,?)",
          input.id,
          actor,
          Date.now(),
          result.added,
          result.changed,
        );
        for (const [index, change] of applied.entries())
          storage.sql.exec(
            "INSERT INTO table_import_changes(history,position,data) VALUES(?,?,?)",
            input.id,
            index,
            JSON.stringify(historyChange(change)),
          );
        storage.sql.exec(
          "UPDATE table_bases SET fingerprint=?,result=? WHERE id=? AND fingerprint IS NULL",
          saved.fingerprint,
          JSON.stringify(result),
          saved.base,
        );
        env.changes.catalog();
      }
      const base = storage.sql
        .exec<{ expires_at: number }>("SELECT expires_at FROM table_bases WHERE id=?", saved.base)
        .one();
      storage.sql.exec(
        "UPDATE table_previews SET result=?,command_key=?,command_body=?,expires_at=? WHERE id=?",
        JSON.stringify(result),
        identity.key,
        body,
        base.expires_at + day,
        input.id,
      );
      return { status: 200, body: result };
    });
    return { ...view(saved, plan), result: result.body };
  });
  if ("refresh" in outcome)
    throw new ApiError("VERSION_CONFLICT", "Данные изменились. Проверьте ещё раз", { preview: outcome.refresh });
  return outcome;
}
