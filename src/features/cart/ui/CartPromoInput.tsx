import { X } from "lucide-react";
import { type RefObject, useId } from "react";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";

export function CartPromoInput({
  input,
  error,
  count,
  disabled,
  pending,
  canSubmit,
  field,
  trigger,
  onChange,
  open,
  apply,
  remove,
}: {
  input: string;
  error: string;
  count: number;
  disabled: boolean;
  pending: boolean;
  canSubmit: boolean;
  field: RefObject<HTMLFormElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  onChange: (value: string) => void;
  open: () => void;
  apply: () => void;
  remove?: () => void;
}) {
  const errorId = useId();
  return (
    <form
      ref={field}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit && !disabled) apply();
      }}
    >
      <div className="b1-promo-row">
        <div className="b1-promo-field">
          <Input
            label="Промокод"
            aria-describedby={error ? errorId : undefined}
            placeholder="Промокод"
            autoComplete="off"
            maxLength={40}
            value={input}
            disabled={disabled || pending}
            className={count > 0 ? "b1-code-with-ticket" : ""}
            onChange={(event) => onChange(event.target.value)}
          />
          {count > 0 && (
            <button
              type="button"
              ref={trigger}
              className="b1-ticket"
              aria-label={`Ваши промокоды: ${count} подходят сейчас`}
              onClick={open}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
              </svg>
              <span>{count}</span>
            </button>
          )}
        </div>
        {remove && (
          <IconButton aria-label="Снять промокод" disabled={disabled || pending} onClick={remove}>
            <X size={19} />
          </IconButton>
        )}
        <Button type="submit" variant="soft" disabled={!canSubmit || disabled} loading={pending}>
          Применить
        </Button>
      </div>
      {error && (
        <p id={errorId} className="b1-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
