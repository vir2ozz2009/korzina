import { useLayoutEffect, useRef, useState } from "react";

// Same measurement and spacing rule as approved BUGS-NEXT revision 483798541211410432.
export function useFittingRail(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      if (!count) {
        setFits(true);
        return;
      }
      const items = Array.from(el.children) as HTMLElement[];
      const sum = items.reduce((s, e) => s + e.getBoundingClientRect().width, 0);
      const css = getComputedStyle(el);
      const available = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      if (available > 0) setFits(sum + Math.max(0, items.length - 1) * 8 <= available + 0.1);
    };
    const obs = new ResizeObserver(read);
    obs.observe(el);
    read();
    return () => obs.disconnect();
  }, [count]);
  return { ref, "data-fits": fits };
}
