import { useEffect, useState } from "react";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { RateLimit } from "../api";
import { SessionLogin } from "./SessionLogin";
export function Feedback({ error, retry, label = "Повторить" }: { error: unknown; retry: () => void; label?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (error instanceof RateLimit) {
      const id = setTimeout(() => setNow(Date.now()), Math.max(0, error.until - Date.now()));
      return () => clearTimeout(id);
    }
  }, [error]);
  if (error instanceof HttpError && error.status === 401) return <SessionLogin ready={retry} />;
  return (
    <div role="alert" className="grid gap-2">
      <p>{error instanceof HttpError ? error.message : "Не удалось загрузить"}</p>
      {!(error instanceof HttpError && [401, 403].includes(error.status)) && (
        <Button disabled={error instanceof RateLimit && now < error.until} variant="secondary" onClick={retry}>
          {label}
        </Button>
      )}
    </div>
  );
}
