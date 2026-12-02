import type { ReactNode } from "react";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
export function ProgramSwitch({
  sheet,
  notices,
  busy,
  close,
  submit,
}: {
  sheet: "enable" | "disable";
  notices: ReactNode;
  busy: boolean;
  close: () => void;
  submit: (action: "enable" | "disable") => void;
}) {
  return (
    <Sheet
      open
      title={sheet === "disable" ? "Отключить программу?" : "Включить программу?"}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <div className="grid gap-4">
        {notices}
        <p>
          {sheet === "disable"
            ? "Скидка перестанет применяться. Открытые корзины пересчитаются, увеличение суммы потребует подтверждения. Выбор, история и даты сохранятся; оформленные заказы не изменятся."
            : "Скидка снова применится к сохранённым действующим выборам."}
        </p>
        <Button full disabled={busy} onClick={() => submit(sheet)}>
          {sheet === "disable" ? "Отключить" : "Включить"}
        </Button>
        <Button full variant="secondary" onClick={close}>
          {sheet === "disable" ? "Оставить включённой" : "Назад"}
        </Button>
      </div>
    </Sheet>
  );
}
