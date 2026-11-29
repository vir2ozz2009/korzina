import { Button } from "../../../../ui/Button";
import { Input } from "../../../../ui/Input";

export function CustomerSearch({
  value,
  change,
  submit,
}: {
  value: string;
  change: (value: string) => void;
  submit: () => void;
}) {
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Input
        label="Поиск по имени или телефону"
        placeholder="Имя или телефон"
        value={value}
        onChange={(event) => change(event.target.value)}
      />
      <Button type="submit" variant="secondary" full>
        Найти
      </Button>
    </form>
  );
}
