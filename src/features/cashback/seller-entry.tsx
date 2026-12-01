import { ChevronRight } from "lucide-react";
import { HttpError } from "../../shared/http-error";
import { fromBasisPoints } from "../../shared/money";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { useSellerCashback } from "./seller-api";
import { ProgramStatus, programCaption } from "./seller-terms";
import { CashbackMark } from "./ui/CashbackMark";

export function SellerCashbackEntry({ store, account, open }: { store: string; account: string; open: () => void }) {
  const query = useSellerCashback(store, account);
  if (query.error instanceof HttpError && [401, 403].includes(query.error.status)) return null;
  if (!query.data)
    return query.isError ? (
      <Card>
        <p>Не удалось загрузить кэшбэк</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Повторить
        </Button>
      </Card>
    ) : null;
  const program = query.data;
  return (
    <button type="button" onClick={open} className="w-full space-y-3 rounded-xl bg-card p-4 text-left">
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-title-3">
          <CashbackMark />
          Кэшбэк
        </h2>
        <ProgramStatus program={program} />
      </div>
      <p className="text-small text-muted-foreground">{programCaption(program)}</p>
      {program.published && (
        <p className="text-label">
          Начисление {fromBasisPoints(program.published.rateBps)}% · списание до{" "}
          {fromBasisPoints(program.published.limitBps)}%
        </p>
      )}
      <span className="inline-flex items-center gap-1 text-label text-primary-text">
        {program.published ? "Управлять программой" : "Настроить кэшбэк"}
        <ChevronRight size={18} />
      </span>
    </button>
  );
}
