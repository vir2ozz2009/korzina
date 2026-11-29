import { useState } from "react";
import { Button } from "../../../../ui/Button";
import { BatchItems } from "./BatchItems";

export function BatchResultView({
  result,
  retrying,
  error,
  retry,
  close,
  store,
}: {
  result: {
    id: string;
    total: number;
    issued: number;
    failed: number;
    pending: number;
    errors: { recipientId: string; error: string }[];
  };
  retrying: boolean;
  error?: string;
  retry: () => void;
  close: () => void;
  store: string;
}) {
  const [details, setDetails] = useState(false);
  return (
    <div className="space-y-3">
      <h3 className="text-title-3">Результат выдачи</h3>
      <p>
        Всего: {result.total} · Выдано: {result.issued} · Не выдано: {result.failed} · Ожидают: {result.pending}
      </p>
      {result.errors.map((item) => (
        <p key={item.recipientId}>
          Покупатель {item.recipientId.slice(0, 6)}: {item.error}
        </p>
      ))}
      {result.failed > result.errors.length && <p>Показаны первые {result.errors.length} ошибок.</p>}
      <Button full variant="secondary" onClick={() => setDetails(!details)}>
        {details ? "Скрыть результат" : "Все результаты"}
      </Button>
      {details && <BatchItems store={store} id={result.id} />}
      {error && <p role="alert">Повтор не подтверждён. {error}</p>}
      {result.failed > 0 && (
        <Button full variant="secondary" loading={retrying} onClick={retry}>
          Повторить неуспешные
        </Button>
      )}
      <Button full disabled={retrying} onClick={close}>
        Готово
      </Button>
    </div>
  );
}
