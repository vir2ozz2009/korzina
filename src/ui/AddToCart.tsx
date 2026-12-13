import { LoaderCircle, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button";
import { interactive } from "./interactive";
export interface AddToCartProps {
  value: number;
  max: number;
  min?: number;
  onChange: (value: number) => void;
  size?: "md" | "lg";
  loading?: boolean;
  disabled?: boolean;
  onChooseVariant?: () => void;
  summary?: ReactNode;
  limitReason?: string | null;
}
export function AddToCart({
  value,
  max,
  min = 0,
  onChange,
  size = "md",
  loading,
  disabled,
  onChooseVariant,
  summary,
  limitReason,
}: AddToCartProps) {
  if (value === 0)
    return (
      <Button
        full
        size={size}
        variant="soft"
        aria-label={onChooseVariant ? "Выбрать фасовку" : "Добавить в корзину"}
        loading={loading}
        disabled={disabled || max <= 0}
        onClick={() => (onChooseVariant ? onChooseVariant() : onChange(1))}
      >
        <Plus size={24} />
      </Button>
    );
  const blocked = disabled || loading;
  return (
    <div className="min-w-0">
      <div
        aria-busy={loading || undefined}
        className={`${summary ? "b2-buy-stepper" : ""} relative flex items-center justify-between rounded-pill bg-primary text-primary-foreground ${size === "lg" ? "h-(--control-lg)" : "h-(--control-md)"}`}
      >
        <button
          type="button"
          aria-label="Убрать одну штуку"
          disabled={blocked || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className={`${interactive} flex size-11 items-center justify-center rounded-pill`}
        >
          <Minus size={20} />
        </button>
        <output aria-label="В корзине" className="text-label">
          {loading ? (
            <LoaderCircle aria-label="Загрузка" className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            (summary ?? value)
          )}
        </output>
        <button
          type="button"
          aria-label="Добавить одну штуку"
          title={value >= max ? "Больше нет" : undefined}
          disabled={blocked || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className={`${interactive} flex size-11 items-center justify-center rounded-pill`}
        >
          <Plus size={20} />
        </button>
      </div>
      {value >= max && limitReason !== null && (
        <p role="status" className="text-small text-muted-foreground">
          {limitReason ?? (max >= 999 ? "Не больше 999 шт." : max <= 0 ? "Нет в наличии" : "Больше нет")}
        </p>
      )}
    </div>
  );
}
