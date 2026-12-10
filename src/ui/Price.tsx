import { useLayoutEffect, useRef } from "react";
import { formatMinor } from "../shared/money";
export interface PriceProps {
  amountMinor: number;
  from?: boolean;
  oldMinor?: number;
  currency: string;
  compact?: boolean;
  size?: "price" | "display" | "title-3" | "label";
}
const sizes = { label: "text-label", price: "text-price", display: "text-display", "title-3": "text-title-3" };
export function Price({ amountMinor, oldMinor, from, currency, size = "price", compact }: PriceProps) {
  const label = `${from ? "от " : ""}${formatMinor(amountMinor, currency)}`;
  const valueRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const value = valueRef.current;
    const frame = value?.parentElement;
    if (!value || !frame || !label || size !== "price") return;
    const resizePrice = () => {
      value.style.fontSize = "";
      value.classList.remove("text-title-3");
      value.classList.add("text-price");
      if (value.scrollWidth > frame.clientWidth) value.classList.replace("text-price", "text-title-3");
      if (compact && value.scrollWidth > frame.clientWidth)
        value.style.fontSize = `${(18 * frame.clientWidth) / value.scrollWidth}px`;
      if (compact && oldMinor !== undefined) {
        const old = frame.querySelector("del");
        if (old) {
          old.style.display = "";
          if (value.getBoundingClientRect().width + old.getBoundingClientRect().width + 8 > frame.clientWidth)
            old.style.display = "none";
        }
      }
    };
    const observer = new ResizeObserver(resizePrice);
    observer.observe(frame);
    resizePrice();
    return () => observer.disconnect();
  }, [label, size, compact, oldMinor]);
  const discount = oldMinor !== undefined && oldMinor > amountMinor;
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-x-2 gap-y-0">
      <span
        ref={valueRef}
        className={`shrink-0 whitespace-nowrap ${sizes[size]} ${discount ? "text-primary-text" : ""}`}
      >
        {label}
      </span>
      {discount && (
        <del className="whitespace-nowrap text-meta text-subtle-foreground">{formatMinor(oldMinor, currency)}</del>
      )}
    </span>
  );
}
