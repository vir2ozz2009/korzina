import { LoaderCircle, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { usePointerFocus } from "./usePointerFocus";
export function TileCounter({
  value,
  max,
  min = 0,
  onChange,
  onChooseVariant,
  chooseVariantLabel,
  disabled,
  pending,
  error,
  context,
  name,
}: {
  value: number;
  max: number;
  min?: number;
  onChange: (n: number) => void;
  onChooseVariant?: () => void;
  chooseVariantLabel?: string;
  disabled?: boolean;
  pending?: boolean;
  error?: boolean;
  context: string;
  name: string;
}) {
  const [expanded, setExpanded] = useState(0),
    [focused, setFocused] = useState(false);
  const pointerFocus = usePointerFocus();
  const expand = () => {
    setExpanded((n) => n + 1);
  };
  useEffect(() => {
    if (value === 0) setExpanded(0);
  }, [value]);
  useEffect(() => {
    if (value === 0 || !expanded || focused || pending || error) return;
    const timer = setTimeout(() => setExpanded(0), 2000);
    return () => clearTimeout(timer);
  }, [value, expanded, focused, pending, error]);
  const label = `${context} ${value}, изменить количество: ${name}`;
  const change = (n: number) => {
    onChange(n);
    expand();
  };
  return (
    <fieldset
      {...pointerFocus}
      aria-label={label}
      className="t145-counter"
      onPointerDown={() => expanded && expand()}
      onKeyDown={() => expanded && expand()}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false);
      }}
    >
      {value > 0 && expanded && !onChooseVariant ? (
        <div className="t145-stepper">
          <button
            type="button"
            disabled={disabled || pending || value <= min}
            aria-label={`Уменьшить: ${name}`}
            onClick={() => change(Math.max(min, value - 1))}
          >
            <Minus size={18} />
          </button>
          <output aria-live="polite">
            {pending ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" /> : value}
          </output>
          <button
            type="button"
            disabled={disabled || pending || value >= max}
            aria-label={`Увеличить: ${name}`}
            onClick={() => change(Math.min(max, value + 1))}
          >
            <Plus size={18} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`t145-circle ${value > 0 ? "t145-filled" : ""}`}
          aria-label={
            onChooseVariant
              ? (chooseVariantLabel ?? `Выбрать фасовку: ${name}`)
              : value > 0
                ? label
                : `Добавить: ${name}`
          }
          aria-haspopup={onChooseVariant ? "dialog" : undefined}
          disabled={disabled || pending || (max <= 0 && value <= 0)}
          onClick={(e) => {
            if (onChooseVariant) {
              e.currentTarget.focus({ preventScroll: true });
              onChooseVariant();
            } else if (value > 0) expand();
            else change(1);
          }}
        >
          {pending ? (
            <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />
          ) : value > 0 ? (
            value
          ) : (
            <Plus size={22} />
          )}
        </button>
      )}
    </fieldset>
  );
}
