import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { CashbackProgram, CashbackTerms } from "../../shared/contracts/cashback";
import { HttpError } from "../../shared/http-error";
import { fromBasisPoints } from "../../shared/money";
import { useCatalogNav } from "../seller";
import { type ProgramCommand, saveSellerProgram, useSellerCashback } from "./seller-api";
import {
  type PendingProgramCommand,
  programRecoveryKey,
  readPendingProgramCommand,
  storePendingProgramCommand,
} from "./seller-recovery";
import { editableTerms, parsePercent } from "./seller-terms";

export function useSellerCashbackEditor(store: string, account: string, initial: CashbackProgram) {
  const nav = useCatalogNav(store);
  const query = useSellerCashback(store, account);
  const recoveryKey = programRecoveryKey(store, account);
  const [pending, setPending] = useState(() => readPendingProgramCommand(recoveryKey));
  const [program, setProgram] = useState(initial);
  const [fields, setFields] = useState(() =>
    pending?.input.terms
      ? {
          rate: String(fromBasisPoints(pending.input.terms.rateBps)),
          limit: String(fromBasisPoints(pending.input.terms.limitBps)),
        }
      : editableTerms(initial),
  );
  const [saved, setSaved] = useState(() => editableTerms(initial));
  const [validating, setValidating] = useState(false);
  const [panel, setPanel] = useState<"summary" | "pause" | "resume">();
  const [example, setExample] = useState<CashbackTerms>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [denied, setDenied] = useState(false);
  const operation = useRef<PendingProgramCommand | undefined>(pending);
  const form = useRef<HTMLFieldSetElement>(null);
  const publishButton = useRef<HTMLButtonElement>(null);
  const dirty = fields.rate !== saved.rate || fields.limit !== saved.limit;
  const blocker = useBlocker({
    enableBeforeUnload: dirty || busy,
    shouldBlockFn: () => dirty || busy,
    withResolver: true,
  });
  function validate() {
    setValidating(true);
    const rateBps = parsePercent(fields.rate),
      limitBps = parsePercent(fields.limit);
    if (rateBps === undefined || limitBps === undefined) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    return { rateBps, limitBps };
  }
  async function save(action: ProgramCommand["action"]) {
    if (busy || conflict || pending) return;
    const terms = action === "save" || action === "publish" ? validate() : undefined;
    if ((action === "save" || action === "publish") && !terms) return;
    const input = { action, expectedRevision: program.revision, ...(terms && { terms }) };
    const command = { input, key: crypto.randomUUID() };
    operation.current = command;
    storePendingProgramCommand(recoveryKey, command);
    await perform(command);
  }
  async function recover() {
    if (!busy && operation.current) await perform(operation.current);
  }
  async function perform(command: PendingProgramCommand) {
    const { input, key } = command;
    const { action, terms } = input;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await saveSellerProgram(store, input, key);
      setProgram(next);
      if (terms) {
        const value = editableTerms(next);
        setFields(value);
        setSaved(value);
      }
      operation.current = undefined;
      setPending(undefined);
      storePendingProgramCommand(recoveryKey);
      setPanel(undefined);
      setExample(undefined);
      setMessage(
        action === "save"
          ? next.published
            ? "Черновик сохранён. Покупки используют опубликованные условия."
            : "Черновик сохранён. Кэшбэк ещё не действует."
          : action === "publish"
            ? "Программа опубликована"
            : action === "pause"
              ? "Программа на паузе. Кэшбэк покупателей сохранён."
              : "Программа возобновлена",
      );
      void query.refetch();
    } catch (failure) {
      if (!(failure instanceof HttpError) || failure.status >= 500) {
        setPending(command);
      } else {
        operation.current = undefined;
        setPending(undefined);
        storePendingProgramCommand(recoveryKey);
      }
      if (failure instanceof HttpError && [401, 403].includes(failure.status)) setDenied(true);
      if (failure instanceof HttpError && failure.code === "VERSION_CONFLICT") setConflict(true);
      setError(
        failure instanceof TypeError
          ? "Нет связи. Проверьте результат и повторите запрос с тем же ключом."
          : failure instanceof Error
            ? failure.message
            : "Не удалось сохранить. Повторите.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (pending) {
      await recover();
      return;
    }
    const result = await query.refetch();
    if (result.data && !result.isError) {
      setProgram(result.data);
      setConflict(false);
      setError("");
      operation.current = undefined;
      setMessage("Действующие условия обновлены. Ваши поля сохранены — проверьте их перед публикацией.");
    }
  }
  const label = program.published ? "Опубликовать новые условия" : "Опубликовать";
  const changed =
    !!program.published &&
    (parsePercent(fields.rate) !== program.published.rateBps ||
      parsePercent(fields.limit) !== program.published.limitBps);
  return {
    nav,
    program,
    fields,
    setFields,
    validating,
    panel,
    setPanel,
    example,
    setExample,
    busy,
    pending,
    recover,
    error,
    message,
    conflict,
    denied,
    form,
    publishButton,
    blocker,
    validate,
    save,
    refresh,
    label,
    changed,
  };
}
