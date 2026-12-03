import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { errorKind, HttpError } from "../../shared/http-error";
import { formatMinor, minorInput, parseMinorInput } from "../../shared/money";
import { type ProgramInput, programResult, type SellerPage, saveProgram } from "./api";
import { type Attempt, readAttempt, storeAttempt, unknownResult } from "./session";
export function useProgramEditor(store: string, account: string, initial: SellerPage, refresh: () => Promise<unknown>) {
  const scope = `seller:${store}:${account}`,
    savedAttempt = useRef(readAttempt<ProgramInput>(scope));
  const [program, setProgram] = useState(initial.program),
    [pending, setPending] = useState(savedAttempt.current);
  const [fields, setFields] = useState(
    () =>
      readAttempt<string[]>(`fields:${scope}`)?.input ??
      [
        savedAttempt.current?.input.terms?.discountMinor ?? initial.program.terms?.discountMinor,
        savedAttempt.current?.input.terms?.rewardMinor ?? initial.program.terms?.rewardMinor,
      ].map((v) => (v === undefined ? "" : minorInput(v, initial.currency))),
  );
  const [saved, setSaved] = useState(() =>
    [initial.program.terms?.discountMinor, initial.program.terms?.rewardMinor].map((v) =>
      v === undefined ? "" : minorInput(v, initial.currency),
    ),
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [denied, setDenied] = useState(false),
    [validating, setValidating] = useState(false),
    [conflict, setConflict] = useState(false);
  const form = useRef<HTMLFieldSetElement>(null),
    lock = useRef(false);
  const dirty = fields.some((v, i) => v !== saved[i]);
  const blocker = useBlocker({
    enableBeforeUnload: dirty || busy,
    shouldBlockFn: () => dirty || busy,
    withResolver: true,
  });
  const amounts = fields.map((v) => parseMinorInput(v, initial.currency));
  const invalid = amounts.map((v) => v === undefined || v < 1 || v > 1_000_000_000);
  async function perform(attempt: Attempt<ProgramInput>, recover = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = recover ? (await programResult(store, attempt.key)).result : null;
      const next = result ?? (await saveProgram(store, attempt.input, attempt.key));
      setProgram(next);
      setPending(undefined);
      storeAttempt(scope);
      storeAttempt(`fields:${scope}`);
      const values = [next.terms?.discountMinor, next.terms?.rewardMinor].map((v) =>
        v === undefined ? "" : minorInput(v, initial.currency),
      );
      setSaved(values);
      setFields(values);
      setConflict(false);
      await refresh();
    } catch (e) {
      if (errorKind(e) === "access") {
        setDenied(true);
        setPending(undefined);
        storeAttempt(scope);
      } else if (unknownResult(e)) setPending(attempt);
      else {
        setPending(undefined);
        storeAttempt(scope);
        if (e instanceof HttpError && e.status === 409) {
          setConflict(true);
          await refresh();
        }
      }
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function save(action: ProgramInput["action"]) {
    if (busy || pending || conflict) return;
    if (action === "save" && invalid.some(Boolean)) {
      setValidating(true);
      requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus());
      return;
    }
    const attempt: Attempt<ProgramInput> = {
      key: crypto.randomUUID(),
      input: {
        action,
        expectedVersion: program.version,
        ...(action === "save"
          ? { terms: { discountMinor: amounts[0] as number, rewardMinor: amounts[1] as number } }
          : {}),
      },
    };
    savedAttempt.current = attempt;
    storeAttempt(scope, attempt);
    void perform(attempt);
  }
  function confirmVersion(next: SellerPage["program"]) {
    setProgram(next);
    setConflict(false);
  }
  return {
    program,
    fields,
    setFields,
    dirty,
    busy,
    error,
    denied,
    pending,
    conflict,
    confirmVersion,
    form,
    invalid: invalid.map((v) =>
      validating && v
        ? `Введите сумму от ${minorInput(1, initial.currency)} до ${formatMinor(1_000_000_000, initial.currency)}`
        : undefined,
    ),
    blocker,
    save,
    recover: () => pending && void perform(pending, true),
    preserveFields: () => storeAttempt(`fields:${scope}`, { key: "fields", input: fields }),
    discardFields: () => storeAttempt(`fields:${scope}`),
  };
}
