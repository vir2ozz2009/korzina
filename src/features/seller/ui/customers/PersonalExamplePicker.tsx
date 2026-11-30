import { Button } from "../../../../ui/Button";
import { Sheet } from "../../../../ui/Sheet";

export function PersonalExamplePicker({
  open,
  close,
  variants,
  lines,
  change,
}: {
  open: boolean;
  close: () => void;
  variants: { id: string; name: string; productName: string }[];
  lines?: Record<string, number>;
  change: (id: string, quantity: number) => void;
}) {
  return (
    <Sheet
      open={open}
      unmountOnClose
      title="Товары для примера"
      form
      onBack={close}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <div className="space-y-3">
        {variants.map((item) => (
          <label key={item.id} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={!!lines?.[item.id]}
              disabled={!lines?.[item.id] && Object.keys(lines ?? {}).length >= 50}
              onChange={(event) => change(item.id, event.target.checked ? 1 : 0)}
            />
            {item.productName} · {item.name}
          </label>
        ))}
        <Button full onClick={close}>
          Готово
        </Button>
      </div>
    </Sheet>
  );
}
