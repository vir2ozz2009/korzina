import { Button } from "../../../../ui/Button";
export function PersonalIssueButton({
  busy,
  valid,
  replacing,
  confirmed,
  submit,
}: {
  busy: boolean;
  valid: boolean;
  replacing: boolean;
  confirmed: boolean;
  submit: () => void;
}) {
  return (
    <div className="sticky bottom-0 bg-card pt-3 pb-1">
      <Button full loading={busy} disabled={!valid} onClick={submit}>
        {replacing ? (confirmed ? "Подтвердить замену" : "Заменить постоянную скидку") : "Выдать скидку"}
      </Button>
    </div>
  );
}

export function PersonalFormActions({
  issueError,
  groupError,
  groupEligible,
  valid,
  busy,
  permanentLabel,
  confirmReplace,
  value,
  showExample,
  issue,
}: {
  issueError?: string;
  groupError?: string;
  groupEligible?: number;
  valid: boolean;
  busy: boolean;
  permanentLabel?: string;
  confirmReplace: boolean;
  value: string;
  showExample: () => void;
  issue: () => void;
}) {
  return (
    <>
      {issueError && <p role="alert">{issueError}</p>}
      {groupError && <p role="alert">Результат не подтверждён. {groupError} Повторите запрос.</p>}
      {groupEligible === 0 && <p>Пример недоступен: нет подтверждённого получателя.</p>}
      <Button full variant="secondary" disabled={!valid || groupEligible === 0} onClick={showExample}>
        Посмотреть в корзине
      </Button>
      {permanentLabel && <p>Действующая скидка: {permanentLabel}. Новая скидка заменит её.</p>}
      {confirmReplace && (
        <p>Подтвердите замену действующей скидки на {value}%. Прежняя скидка будет отозвана при выдаче новой.</p>
      )}
      <PersonalIssueButton
        busy={busy}
        valid={valid && groupEligible !== 0}
        replacing={!!permanentLabel}
        confirmed={confirmReplace}
        submit={issue}
      />
    </>
  );
}
