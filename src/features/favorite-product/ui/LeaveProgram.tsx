import type { ReactNode } from "react";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Sheet } from "../../../ui/Sheet";
export function PendingProgram({
  children,
  check,
  busy,
  disabled,
}: {
  children: ReactNode;
  check: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <Card role="status">
      <p>{children}</p>
      <Button loading={busy} disabled={disabled} onClick={check}>
        Проверить результат
      </Button>
    </Card>
  );
}
export function LeaveProgram({
  blocked,
  busy,
  reset,
  proceed,
}: {
  blocked: boolean;
  busy: boolean;
  reset?: () => void;
  proceed?: () => void;
}) {
  return (
    <Sheet
      open={blocked}
      title="Выйти без сохранения?"
      onOpenChange={(o) => {
        if (!o) reset?.();
      }}
    >
      <div className="grid gap-4">
        <p>Введённые изменения будут потеряны. Последний сохранённый черновик останется.</p>
        <Button full disabled={busy} onClick={() => proceed?.()}>
          Отбросить изменения
        </Button>
        <Button full variant="secondary" onClick={() => reset?.()}>
          Остаться
        </Button>
      </div>
    </Sheet>
  );
}
