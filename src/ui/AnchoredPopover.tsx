import { X } from "lucide-react";
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { OverlayPortalContext } from "./OverlayPortalContext";
import { usePointerFocus } from "./usePointerFocus";

// Geometry and measured partial row copied from MagicPath 482816967678509056.
export function AnchoredPopover({
  anchor,
  title,
  children,
  onClose,
}: {
  anchor: HTMLElement | null;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const pointerFocus = usePointerFocus(anchor?.closest("[data-pointer-focus]") != null);
  const close = useRef(onClose);
  close.current = onClose;
  const [position, setPosition] = useState({ x: 12, y: 80, width: 260, height: 48, ax: 12, ay: 132 });
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const origin = anchor ?? (document.activeElement as HTMLElement);
    // A native modal makes the page inert, but Safari still scrolls its background.
    // Keep the card and its fixed picker together; the picker retains its own scroll.
    const root = document.documentElement;
    const previousOverflow = [root.style.overflow, document.body.style.overflow];
    root.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const preventBackgroundScroll = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest(".b2-pop-scroll, [data-vaul-drawer]"))
        event.preventDefault();
    };
    document.addEventListener("touchmove", preventBackgroundScroll, { passive: false });
    document.addEventListener("wheel", preventBackgroundScroll, { passive: false });
    dialog.showModal();
    // Native initial focus can land on the scroll container and disappear when it resizes.
    closeButton.current?.focus({ preventScroll: true });
    const measure = () => {
      const frameWidth = Math.min(480, window.innerWidth),
        left = (window.innerWidth - frameWidth) / 2;
      const top = window.visualViewport?.offsetTop ?? 0;
      const bottom = top + (window.visualViewport?.height ?? window.innerHeight);
      const rect = anchor?.getBoundingClientRect();
      const ax = Math.max(left + 12, Math.min(rect?.left ?? left + frameWidth - 64, left + frameWidth - 56)),
        ay = Math.max(top + 8, Math.min(rect?.top ?? top + 160, bottom - 52));
      const width = Math.min(336, frameWidth * 0.7);
      const belowSpace = Math.max(0, bottom - ay - 64),
        aboveSpace = Math.max(0, ay - top - 12);
      const heights = Array.from(dialog.querySelector(".b2-variant-rows")?.children ?? []).map(
        (row) => row.getBoundingClientRect().height,
      );
      const total = Math.max(48, (dialog.querySelector(".b2-pop-content")?.getBoundingClientRect().height ?? 40) + 8);
      const preferredHeight = Math.min(total, 5.5 * 48 + 8);
      const below = belowSpace >= preferredHeight || belowSpace >= aboveSpace;
      const limit = Math.max(24, Math.min(preferredHeight, below ? belowSpace : aboveSpace));
      let height = Math.min(total, limit);
      if (total > limit && heights.length) {
        let prefix = 0;
        for (const h of heights) {
          const candidate = prefix + h / 2 + 8;
          if (candidate <= limit) height = candidate;
          else break;
          prefix += h;
        }
      }
      const next = {
        x: Math.max(left + 12, Math.min(ax + 44 - width, left + frameWidth - width - 12)),
        y: below ? ay + 52 : Math.max(top + 8, ay - height - 10),
        width,
        height,
        ax,
        ay,
      };
      setPosition((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    const content = dialog.querySelector(".b2-pop-content");
    if (content) observer.observe(content);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
      document.removeEventListener("touchmove", preventBackgroundScroll);
      document.removeEventListener("wheel", preventBackgroundScroll);
      dialog.close();
      root.style.overflow = previousOverflow[0];
      document.body.style.overflow = previousOverflow[1];
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, [anchor]);
  return (
    <dialog
      {...pointerFocus}
      ref={ref}
      aria-label={title}
      className="b2-popover"
      style={
        {
          left: position.x,
          top: position.y,
          width: position.width,
          "--b2-picker-max-height": `${position.height}px`,
        } as CSSProperties
      }
      onKeyDown={(e) => {
        if (e.defaultPrevented || (e.target instanceof Element && e.target.closest("[data-vaul-drawer]"))) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close.current();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!ref.current?.querySelector("[data-vaul-drawer][data-state=open]")) close.current();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close.current();
      }}
    >
      <button
        ref={closeButton}
        type="button"
        className="b2-trigger-close"
        style={{ left: position.ax, top: position.ay }}
        aria-label="Закрыть выбор фасовки"
        onClick={onClose}
      >
        <X size={22} />
      </button>
      <div className="b2-pop-scroll overscroll-contain touch-pan-y">
        <div className="b2-pop-content">
          <OverlayPortalContext value={ref}>{children}</OverlayPortalContext>
        </div>
      </div>
    </dialog>
  );
}
