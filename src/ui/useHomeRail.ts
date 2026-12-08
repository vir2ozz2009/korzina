import { useLayoutEffect, useRef } from "react";

// Keep the two home rails independent; remember the item, rather than its old index.
const positions = new Map<string, { id?: string; index: number; offset: number; focus?: string }>();
export function useHomeRail(key: string, ids: readonly string[]) {
  const ref = useRef<HTMLDivElement>(null);
  const signature = ids.join(",");
  const focused = useRef<string | undefined>(undefined);
  const remember = () => {
    const rail = ref.current;
    if (!rail) return;
    const items = [...rail.querySelectorAll<HTMLElement>("[data-rail-item]")];
    const index = Math.max(
      0,
      items.findIndex((item) => item.offsetLeft + item.offsetWidth > rail.scrollLeft),
    );
    const item = items[index];
    positions.set(key, {
      focus: positions.get(key)?.focus,
      id: item?.dataset.railItem,
      index,
      offset: rail.scrollLeft - (item?.offsetLeft ?? 0),
    });
  };
  useLayoutEffect(() => {
    const ids = signature ? signature.split(",") : [];
    const rail = ref.current;
    const saved = positions.get(key);
    if (!rail) {
      if (focused.current) document.querySelector<HTMLElement>("#screen-content")?.focus({ preventScroll: true });
      return;
    }
    const items = [...rail.querySelectorAll<HTMLElement>("[data-rail-item]")];
    const item =
      items.find((item) => item.dataset.railItem === saved?.id) ?? items[Math.min(saved?.index ?? 0, items.length - 1)];
    if (saved) rail.scrollLeft = (item?.offsetLeft ?? 0) + saved.offset;
    const lostFocus = focused.current && !ids.includes(focused.current);
    const target = saved?.focus ?? (lostFocus ? item?.dataset.railItem : undefined);
    if (saved) saved.focus = undefined;
    if (target || lostFocus) {
      const owner = items.find((item) => item.dataset.railItem === target) ?? item;
      (
        owner?.querySelector<HTMLButtonElement>("button") ??
        (owner?.tagName === "BUTTON" ? owner : undefined) ??
        document.querySelector<HTMLElement>("#screen-content")
      )?.focus({ preventScroll: true });
    }
  }, [key, signature]);
  return {
    ref,
    onScroll: remember,
    onFocusCapture: (event: React.FocusEvent<HTMLDivElement>) => {
      focused.current = (event.target.closest("[data-rail-item]") as HTMLElement | null)?.dataset.railItem;
      event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    beforeOpen: (id: string) => {
      remember();
      const saved = positions.get(key);
      if (saved) saved.focus = id;
    },
  };
}
