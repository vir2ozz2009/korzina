import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";

export function PersonalExampleReplacement({
  current,
  next,
  cancel,
  confirm,
}: {
  current: string;
  next: string;
  cancel: () => void;
  confirm: () => void;
}) {
  return (
    <Card>
      <p>Заменить промокод?</p>
      <p>Сейчас: {current}</p>
      <p>Новый: {next}</p>
      <Button variant="secondary" onClick={cancel}>
        Отмена
      </Button>
      <Button onClick={confirm}>Заменить</Button>
    </Card>
  );
}
