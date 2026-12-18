import { ArrowLeft, X } from "lucide-react";
import { type ReactNode, type RefObject, useContext, useId } from "react";
import { Drawer } from "vaul";
import { useShowcaseBanner } from "../shared/showcase-banner";
import { IconButton } from "./IconButton";
import { OverlayPortalContext } from "./OverlayPortalContext";
import { useSheetViewport } from "./useSheetViewport";
export function SheetContent({
  open,
  onOpenChange,
  onBack,
  title,
  description,
  header,
  returnFocus,
  form = false,
  screen = false,
  concealed = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBack?: () => void;
  title: string;
  description?: string;
  header?: ReactNode;
  returnFocus?: RefObject<HTMLElement | null>;
  form?: boolean;
  screen?: boolean;
  concealed?: boolean;
  children: ReactNode;
}) {
  const descriptionId = useId();
  const portal = useContext(OverlayPortalContext);
  const showcaseBanner = useShowcaseBanner();
  const { sheet, scroller } = useSheetViewport(open);
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      repositionInputs={false}
      handleOnly={form || screen}
      noBodyStyles={form || screen}
    >
      <Drawer.Portal container={portal?.current ?? undefined}>
        <Drawer.Overlay className={`fixed inset-0 z-40 bg-foreground/40 ${concealed ? "invisible" : ""}`} />
        <Drawer.Content
          ref={sheet}
          onCloseAutoFocus={(event) => {
            const trigger = returnFocus?.current;
            if (!trigger?.isConnected) return;
            event.preventDefault();
            trigger.focus({ preventScroll: true });
          }}
          data-form-sheet={form || screen || undefined}
          data-screen-sheet={screen || undefined}
          aria-describedby={description ? descriptionId : undefined}
          className={`fixed inset-x-0 z-50 mx-auto flex max-w-(--content-max) flex-col bg-card outline-none ${concealed ? "invisible" : ""} ${screen ? "h-(--sheet-viewport-height,100dvh)" : "rounded-t-xl px-5 pt-3 pb-[max(1.25rem,var(--safe-bottom))] shadow-sheet"}`}
        >
          {showcaseBanner}
          {!form && !screen && <div aria-hidden className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-pill bg-border" />}
          {header ? (
            <>
              <Drawer.Title className="sr-only">{title}</Drawer.Title>
              {header}
            </>
          ) : (
            <div
              className={`flex shrink-0 items-center justify-between gap-3 ${screen ? "min-h-18 px-3 pt-[max(0.75rem,var(--safe-top))] pb-3" : ""}`}
            >
              {onBack && (
                <IconButton aria-label="Назад" onClick={onBack}>
                  <ArrowLeft size={22} />
                </IconButton>
              )}
              <Drawer.Title className={`min-w-0 flex-1 ${screen ? "text-title-2" : "text-title-3"}`}>
                {title}
              </Drawer.Title>
              <Drawer.Close asChild>
                <IconButton aria-label="Закрыть">
                  <X size={22} />
                </IconButton>
              </Drawer.Close>
            </div>
          )}
          {description && (
            <Drawer.Description id={descriptionId} className="mb-3 text-meta text-muted-foreground">
              {description}
            </Drawer.Description>
          )}
          <div
            ref={scroller}
            className={`min-h-0 overflow-y-auto overscroll-contain pt-3 ${screen ? "flex-1 bg-background px-3 pb-[max(0.75rem,var(--safe-bottom))]" : ""}`}
          >
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
