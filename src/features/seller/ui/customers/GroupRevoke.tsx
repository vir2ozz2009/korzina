import { useRef, useState } from "react";
import { Button } from "../../../../ui/Button";
import { Sheet } from "../../../../ui/Sheet";
import { useRevokePersonalBatch } from "../../personal-batch-api";
import { BatchItems } from "./BatchItems";

export function GroupRevoke({ store, batchId }: { store: string; batchId: string }) {
  const [open, setOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [result, setResult] = useState<NonNullable<ReturnType<typeof useRevokePersonalBatch>["data"]>>();
  const mutation = useRevokePersonalBatch(store);
  const key = useRef(crypto.randomUUID());
  function send(operationId?: string) {
    mutation.mutate(
      { batchId, operationId, key: key.current },
      {
        onSuccess: (value) => {
          setResult(value);
          key.current = crypto.randomUUID();
        },
      },
    );
  }
  return (
    <>
      <Button
        full
        variant="secondary"
        onClick={() => {
          key.current = crypto.randomUUID();
          setResult(undefined);
          mutation.reset();
          setOpen(true);
        }}
      >
        Отозвать группу
      </Button>
      {open && (
        <Sheet
          open
          title="Отозвать предложения группы?"
          onOpenChange={(value) => {
            if (!value && !mutation.isPending) setOpen(false);
          }}
        >
          {!result ? (
            <p>Действующие предложения будут отозваны. Использованные и недоступные останутся в истории.</p>
          ) : (
            <>
              <p>
                Отозвано: {result.revoked} · Не отозвано: {result.failed} · Ожидают: {result.pending}
              </p>
              {result.errors.map((error) => (
                <p key={error.offerId}>
                  Предложение {error.offerId.slice(0, 6)}: {error.error}
                </p>
              ))}
              {result.failed > result.errors.length && <p>Показаны первые {result.errors.length} ошибок.</p>}
              <Button full variant="secondary" onClick={() => setShowDetails(!showDetails)}>
                {showDetails ? "Скрыть результат" : "Все результаты"}
              </Button>
              {showDetails && <BatchItems store={store} id={result.id} revocation />}
            </>
          )}
          {mutation.error && <p role="alert">Результат не подтверждён. {mutation.error.message}</p>}
          {!result ? (
            <Button full loading={mutation.isPending} onClick={() => send()}>
              Отозвать группу
            </Button>
          ) : (
            result.failed > 0 && (
              <Button full variant="secondary" loading={mutation.isPending} onClick={() => send(result.id)}>
                Повторить неуспешные
              </Button>
            )
          )}
          <Button full variant="secondary" disabled={mutation.isPending} onClick={() => setOpen(false)}>
            {result ? "Готово" : "Отмена"}
          </Button>
        </Sheet>
      )}
    </>
  );
}
