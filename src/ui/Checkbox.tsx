import type { InputHTMLAttributes } from "react";
export function Checkbox({
  label,
  description,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; description?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-label">
      <input {...props} type="checkbox" className="size-5 shrink-0 accent-primary disabled:opacity-40" />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {description && <span className="block text-small font-normal text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}
