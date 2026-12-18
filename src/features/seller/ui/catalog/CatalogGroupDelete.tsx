import type { SellerGroup } from "../../../../shared/contracts/seller-catalog";
import { Button } from "../../../../ui/Button";
import { Radio } from "../../../../ui/Radio";
import { Sheet } from "../../../../ui/Sheet";

const targetsFor = (rows: SellerGroup[], id: string) => {
  const removed = new Set([id]);
  for (let i = 0; i < rows.length; i++) {
    const before = removed.size;
    for (const row of rows) if (row.parentId && removed.has(row.parentId)) removed.add(row.id);
    if (removed.size === before) break;
  }
  return rows.filter((row) => !removed.has(row.id));
};
export function CatalogGroupDelete({
  category,
  initial,
  groups,
  needsTransfer,
  destination,
  busy,
  error,
  close,
  select,
  confirm,
}: {
  category: boolean;
  initial: SellerGroup;
  groups: SellerGroup[];
  needsTransfer: boolean;
  destination: string | null | undefined;
  busy: boolean;
  error?: string;
  close: () => void;
  select: (value: string | null) => void;
  confirm: () => void;
}) {
  return (
    <Sheet
      open
      title={category ? "Удалить категорию?" : "Удалить бренд?"}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      form
    >
      <div className="space-y-3">
        {needsTransfer && (
          <fieldset>
            <legend className="text-label">Выберите, куда перенести товары</legend>
            <Radio
              name="transfer-target"
              label={category ? "Без категории" : "Без бренда"}
              checked={destination === null}
              disabled={busy}
              onChange={() => select(null)}
            />
            {targetsFor(groups, initial.id).map((row) => (
              <Radio
                key={row.id}
                name="transfer-target"
                label={row.name}
                checked={destination === row.id}
                disabled={busy}
                onChange={() => select(row.id)}
              />
            ))}
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-status-danger-foreground">
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy} onClick={close}>
            Отменить
          </Button>
          <Button loading={busy} disabled={needsTransfer && destination === undefined} onClick={confirm}>
            {needsTransfer ? "Перенести и удалить" : "Удалить"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
