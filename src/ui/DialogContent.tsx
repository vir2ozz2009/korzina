import { useEffect, useId, useRef } from "react";
import { useShowcaseBanner } from "../shared/showcase-banner";
import { Button } from "./Button";
export function DialogContent({
  open,
  onOpenChange,
  title,
  description,
  confirm = "Удалить",
  cancel = "Отмена",
  onConfirm,
  loading = false,
  stackActions = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirm?: string;
  cancel?: string;
  onConfirm: () => void;
  loading?: boolean;
  stackActions?: boolean;
}) {
  const showcaseBanner = useShowcaseBanner();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onCancel={(event) => {
        event.preventDefault();
        if (!loading) onOpenChange(false);
      }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-card p-5 text-foreground shadow-float backdrop:bg-foreground/40"
    >
      {showcaseBanner}
      <h3 id={`${id}-title`} className="text-title-3">
        {title}
      </h3>
      <p id={`${id}-description`} className="mt-3 text-meta text-muted-foreground">
        {description}
      </p>
      <div className={`mt-5 grid gap-2 ${stackActions ? "grid-cols-1 [&>button]:whitespace-normal" : "grid-cols-2"}`}>
        <Button variant="secondary" disabled={loading} onClick={() => onOpenChange(false)} autoFocus>
          {cancel}
        </Button>
        <Button loading={loading} onClick={onConfirm}>
          {confirm}
        </Button>
      </div>
    </dialog>
  );
}
