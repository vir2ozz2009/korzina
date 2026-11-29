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
