import { Button } from "../../../../ui/Button";
export function CustomerListError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <p role="alert">
      Не удалось загрузить покупателей. {message}
      <Button variant="secondary" onClick={retry}>
        Повторить
      </Button>
    </p>
  );
}
