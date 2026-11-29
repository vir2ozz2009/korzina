import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
export function GroupConfirm({
  total,
  eligible,
  value,
  unit,
  throughDate,
  busy,
  error,
  unknown,
  confirm,
  back,
}: {
  total: number;
  eligible: number;
  value: string;
  unit: string;
  throughDate: string | null;
  busy: boolean;
  error?: string;
  unknown: boolean;
  confirm: () => void;
  back: () => void;
}) {
  return (
    <div className="space-y-3">
      <Card>
        <p>
          Выгода: −{value}
          {unit}
        </p>
        <p>До: {throughDate ?? "Без срока"}</p>
        <p>Выбрано: {total}</p>
        <p>Получат предложение: {eligible}</p>
        {eligible < total && <p>Остальным нужен вход через Telegram.</p>}
        <p className="text-small text-muted-foreground">Состав получателей фиксируется при подтверждении.</p>
      </Card>
      {error && (
        <p role="alert">
          {unknown ? "Не удалось подтвердить результат. Проверьте ту же попытку." : "Не удалось выдать скидку."} {error}
        </p>
      )}
      <Button full disabled={!eligible} loading={busy} onClick={confirm}>
        {unknown ? "Проверить результат" : "Подтвердить выдачу"}
      </Button>
      <Button full variant="secondary" disabled={busy || unknown} onClick={back}>
        Назад
      </Button>
    </div>
  );
}
