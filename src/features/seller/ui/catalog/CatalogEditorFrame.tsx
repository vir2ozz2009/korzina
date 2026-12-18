import { useBlocker } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "../../../../ui/Button";
import { Dialog } from "../../../../ui/Dialog";

export type CatalogHeader = {
  title: string;
  onBack?: () => void;
  actions?: ReactNode;
  titleClassName?: string;
  hideSections?: boolean;
  hideShop?: boolean;
  hideBack?: boolean;
  content?: ReactNode;
  status?: ReactNode;
};
export type CatalogFrame = (children: ReactNode, footer?: ReactNode, header?: CatalogHeader) => ReactNode;
export function CatalogEditorFrame({
  frame,
  dirty,
  busy,
  onSave,
  header,
  children,
  simple,
  canSave = true,
}: {
  store: string;
  fallback: string;
  frame: CatalogFrame;
  dirty: boolean;
  busy: boolean;
  onSave: () => void;
  header?: CatalogHeader;
  children: ReactNode;
  simple?: boolean;
  canSave?: boolean;
}) {
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
  const blocker = useBlocker({ enableBeforeUnload: dirty, shouldBlockFn: () => dirty || busy, withResolver: true });
  return frame(
    <>
      <div ref={form} className="smm-editor space-y-3">
        {children}
      </div>
      <Dialog
        open={blocker.status === "blocked"}
        title="Выйти без сохранения?"
        description="Введённые изменения будут потеряны."
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
        confirm="Выйти"
        cancel="Продолжить редактирование"
        stackActions
        loading={busy}
        onConfirm={() => blocker.proceed?.()}
      />
    </>,
    canSave && (simple || dirty) ? (
      <Button full size="lg" loading={busy} disabled={busy} onClick={onSave}>
        Сохранить
      </Button>
    ) : undefined,
    header,
  );
}
