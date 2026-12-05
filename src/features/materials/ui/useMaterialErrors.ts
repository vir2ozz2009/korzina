import { useEffect, useState } from "react";
import { HttpError } from "../../../shared/http-error";

function focus(field?: string) {
  if (!field || !["title", "text", "products", "photoId", "targetId", "endDate"].includes(field)) return;
  requestAnimationFrame(() =>
    [...document.querySelectorAll<HTMLElement>(`[name="${field}"]`)]
      .filter((el) => el.offsetParent !== null)
      .at(-1)
      ?.focus(),
  );
}

export function useMaterialErrors(commandError: unknown) {
  const [error, setError] = useState(""),
    [field, setField] = useState<string>(),
    [accessLost, setAccessLost] = useState(false);
  function invalid(message: string, field?: string) {
    setError(message);
    setField(field);
    focus(field);
  }
  function report(error: unknown) {
    if (error instanceof HttpError && [401, 403].includes(error.status)) setAccessLost(true);
    setError(error instanceof Error ? error.message : "Не удалось загрузить");
  }
  useEffect(() => {
    if (commandError instanceof HttpError) {
      if ([401, 403].includes(commandError.status)) setAccessLost(true);
      const details = commandError.details as { field?: string } | undefined;
      setField(details?.field);
      focus(details?.field);
    }
  }, [commandError]);
  return { error, setError, field, setField, invalid, report, accessLost, deny: () => setAccessLost(true) };
}
