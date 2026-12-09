import { GripVertical } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton";

type Item = { id: string; name: string };
// Structure and gesture from approved canvas 481370124939571200; paged data stays on the server.
export function SortableList<T extends Item>({
  items,
  render,
  onMove,
  disabled,
  total,
  onEndReached,
}: {
  items: T[];
  render: (item: T, index: number) => ReactNode;
  onMove: (id: string, beforeId: string | null, items: T[]) => void;
  disabled: boolean;
  total: number;
  onEndReached?: () => Promise<T[]>;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<T[] | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [loading, setLoading] = useState(false);
  const gesture = useRef<{ id: string; ids: string[]; pointer: number; y: number } | null>(null);
  const frame = useRef(0);
  const restoreFocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef({ items, total, disabled, onMove, onEndReached });
  latest.current = { items, total, disabled, onMove, onEndReached };
  const mounted = useRef(true);
  const fetching = useRef<Promise<T[]> | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, []);
  useEffect(() => {
    const g = gesture.current;
    if (g) {
      if (g.ids.some((id) => !items.some((item) => item.id === id))) {
        cancelAnimationFrame(frame.current);
        gesture.current = null;
        setActive(null);
        setDraft(null);
      } else {
        g.ids.push(...items.filter((item) => !g.ids.includes(item.id)).map((item) => item.id));
        setDraft(g.ids.flatMap((id) => items.filter((item) => item.id === id)));
      }
    }
    if (!disabled && restoreFocus.current && root.current) {
      const row = Array.from(root.current.querySelectorAll<HTMLElement>("[data-sort-id]")).find(
        (el) => el.dataset.sortId === restoreFocus.current,
      );
      row?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
      restoreFocus.current = null;
    }
  }, [disabled, items]);
  async function load() {
    if (!fetching.current) fetching.current = latest.current.onEndReached?.();
    try {
      return (await fetching.current) ?? latest.current.items;
    } finally {
      fetching.current = undefined;
    }
  }
  async function commit(id: string, ids: string[]) {
    setLoading(true);
    try {
      let data = latest.current.items;
      if (ids.at(-1) === id && data.length < latest.current.total) {
        data = await load();
        if (data.length === ids.length) return; // A failed page is not the global end.
        ids = [...ids, ...data.filter((item) => !ids.includes(item.id)).map((item) => item.id)];
      }
      if (!mounted.current || latest.current.disabled) return;
      const index = ids.indexOf(id);
      setAnnouncement(`${data.find((item) => item.id === id)?.name}, место ${index + 1} из ${latest.current.total}`);
      restoreFocus.current = id;
      latest.current.onMove(
        id,
        ids[index + 1] ?? null,
        ids.flatMap((key) => data.filter((item) => item.id === key)),
      );
    } catch {
      /* Page error and retry are owned by the screen. */
    } finally {
      if (mounted.current) setLoading(false);
    }
  }
  function stop(cancel = false) {
    cancelAnimationFrame(frame.current);
    const g = gesture.current;
    gesture.current = null;
    setActive(null);
    setDraft(null);
    if (g && !cancel && g.ids.join() !== latest.current.items.map((item) => item.id).join()) void commit(g.id, g.ids);
  }
  function point(y: number) {
    const g = gesture.current;
    if (!g || !root.current) return;
    const hit = Array.from(root.current.querySelectorAll<HTMLElement>("[data-sort-id]")).find((el) => {
      const r = el.getBoundingClientRect();
      return y >= r.top && y <= r.bottom;
    });
    if (!hit) return;
    const target = g.ids.indexOf(hit.dataset.sortId ?? ""),
      from = g.ids.indexOf(g.id);
    if (target >= 0 && target !== from) {
      g.ids.splice(from, 1);
      g.ids.splice(target, 0, g.id);
      setDraft(g.ids.flatMap((id) => latest.current.items.filter((item) => item.id === id)));
    }
  }
  function scrollEdge() {
    const g = gesture.current;
    if (!g) return;
    const delta = g.y < 128 ? -8 : g.y > window.innerHeight - 128 ? 8 : 0;
    if (delta) {
      window.scrollBy(0, delta);
      point(g.y);
      if (
        document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 180 &&
        latest.current.items.length < latest.current.total
      )
        void load().catch(() => undefined);
    }
    frame.current = requestAnimationFrame(scrollEdge);
  }
  async function keyboard(id: string, index: number, direction: number) {
    const next = index + direction;
    if (next < 0 || next >= total) return;
    setLoading(true);
    try {
      const data = next >= items.length ? await load() : items;
      if (!mounted.current || next >= data.length) return;
      latest.current.items = data;
      const ids = data.map((item) => item.id);
      ids.splice(index, 1);
      ids.splice(next, 0, id);
      await commit(id, ids);
    } catch {
      /* Keep the handle focused for the page retry. */
    } finally {
      if (mounted.current) setLoading(false);
    }
  }
  return (
    <>
      <div ref={root} className="product-card sortable-list">
        {(draft ?? items).map((item, index) => (
          <div key={item.id} data-sort-id={item.id} className={`order-row ${active === item.id ? "is-dragging" : ""}`}>
            {render(item, index)}
            <IconButton
              aria-label={`Перетащить: ${item.name}`}
              aria-description={`${item.name}, место ${index + 1} из ${total}. Стрелки вверх и вниз меняют место.`}
              className="drag-handle"
              disabled={disabled || loading}
              onPointerDown={(e) => {
                if (disabled || loading || e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.focus();
                e.currentTarget.setPointerCapture(e.pointerId);
                gesture.current = {
                  id: item.id,
                  ids: items.map((item) => item.id),
                  pointer: e.pointerId,
                  y: e.clientY,
                };
                setActive(item.id);
                setDraft(items);
                frame.current = requestAnimationFrame(scrollEdge);
              }}
              onPointerMove={(e) => {
                if (gesture.current?.pointer === e.pointerId) {
                  gesture.current.y = e.clientY;
                  point(e.clientY);
                }
              }}
              onPointerUp={(e) => {
                if (gesture.current?.pointer === e.pointerId) stop();
              }}
              onPointerCancel={() => stop(true)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && active) {
                  e.preventDefault();
                  stop(true);
                  return;
                }
                if (!disabled && !loading && ["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  void keyboard(item.id, index, e.key === "ArrowUp" ? -1 : 1);
                }
              }}
            >
              <GripVertical size={24} />
            </IconButton>
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
