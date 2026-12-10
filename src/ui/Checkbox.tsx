import { Check } from "lucide-react";
import { type InputHTMLAttributes, useId } from "react";
export function Checkbox({
  label,
  description,
  trailingRound = false,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  description?: string;
  trailingRound?: boolean;
}) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <label
      htmlFor={id}
      className={`flex min-h-11 cursor-pointer items-center gap-3 text-label ${trailingRound ? "flex-row-reverse justify-between" : ""}`}
    >
      {trailingRound ? (
        <span className="relative flex size-6 shrink-0 items-center justify-center">
          <input
            {...props}
            id={id}
            type="checkbox"
            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:opacity-40"
          />
          <span
            aria-hidden
            className="pointer-events-none flex size-6 items-center justify-center rounded-pill border border-muted-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring [&>svg]:invisible peer-checked:[&>svg]:visible"
          >
            <Check size={16} />
          </span>
        </span>
      ) : (
        <input {...props} id={id} type="checkbox" className="size-5 shrink-0 accent-primary disabled:opacity-40" />
      )}
      <span className="min-w-0">
        <span className="block">{label}</span>
        {description && <span className="block text-small font-normal text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}
