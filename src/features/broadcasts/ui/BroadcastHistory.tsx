import type { RefObject } from "react";
import type { BroadcastRow } from "../../../shared/contracts/broadcasts";
import { Card } from "../../../ui/Card";
export function BroadcastHistory({
  rows,
  historyRef,
  remove,
  zone,
}: {
  rows: BroadcastRow[];
  historyRef: RefObject<HTMLElement | null>;
  remove: (id: string) => void;
  zone: string;
}) {
  return (
    <section ref={historyRef} className="b144-history grid scroll-mt-21 gap-3">
      <h2 className="text-title-3">Прошлые рассылки</h2>
      {!rows.length ? (
        <Card>
          <p className="text-meta text-muted-foreground">Рассылок пока нет</p>
        </Card>
      ) : (
        rows.map((row) => (
          <Card key={row.id}>
            <p className="text-small text-muted-foreground">
              {new Intl.DateTimeFormat("ru-RU", {
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: zone,
              })
                .format(row.createdAt)
                .replace(" в ", ", ")}
            </p>
            <h3 className="text-label b144-history-title line-clamp-2 wrap-anywhere">{row.title}</h3>
            <p className="text-meta">
              Доставлено {row.delivered} из {row.total}
            </p>
            {row.deletionResult && (
              <p role="status" className="text-meta">
                {row.deletionResult}
              </p>
            )}
            {row.deletable && (
              <button
                type="button"
                className="b144-delete min-h-11 text-body text-primary-strong"
                onClick={() => remove(row.id)}
              >
                Удалить у всех
              </button>
            )}
          </Card>
        ))
      )}
    </section>
  );
}
