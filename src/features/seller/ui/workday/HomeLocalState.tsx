import { Button } from "../../../../ui/Button";
export function LocalState({ loading, label, retry }: { loading: boolean; label: string; retry: () => void }) {
  return (
    <div className="sh-local-state flex min-w-0 items-center justify-between gap-2 px-3 py-2 [&_p]:min-w-0 [&_p]:wrap-anywhere [&_.sh-skeleton]:m-0 [&_.sh-skeleton]:flex-1 [&_button]:px-2">
      {loading ? (
        <div
          role="status"
          className="sh-skeleton mt-3 h-11 rounded-md bg-input motion-safe:animate-pulse"
          aria-label={`Загружаем ${label}`}
        />
      ) : (
        <>
          <p className="text-caption" role="alert">
            Не удалось загрузить {label}
          </p>
          <Button variant="ghost" onClick={retry}>
            Повторить
          </Button>
        </>
      )}
    </div>
  );
}
