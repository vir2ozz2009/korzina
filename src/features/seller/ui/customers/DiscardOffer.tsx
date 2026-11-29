import { Button } from "../../../../ui/Button";
export function DiscardOffer({ close, back }: { close: () => void; back: () => void }) {
  return (
    <div className="space-y-3">
      <p>Изменения не сохранятся.</p>
      <Button full onClick={close}>
        Закрыть
      </Button>
      <Button full variant="secondary" onClick={back}>
        Вернуться к форме
      </Button>
    </div>
  );
}
