import { ChevronRight } from "lucide-react";
import type { ReactNode, Ref } from "react";
export interface ListItemProps {
  title: string;
  size?: "md" | "lg";
  ref?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  ariaLabel?: string;
  subtitle?: string;
  description?: ReactNode;
  icon?: ReactNode;
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: "card" | "compact";
}
export function ListItem({
  title,
  size = "md",
  ref,
  disabled,
  ariaLabel,
  subtitle,
  description,
  icon,
  value,
  href,
  onClick,
  variant = "card",
}: ListItemProps) {
  const content = (
    <>
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block ${size === "lg" ? "text-body-lg" : "text-label"} wrap-anywhere`}>{title}</span>
        {(description ?? subtitle) && (
          <span className={`block ${size === "lg" ? "text-caption" : "text-small"} text-muted-foreground`}>
            {description ?? subtitle}
          </span>
        )}
      </span>
      <span className={variant === "compact" ? "text-caption text-primary-strong" : "text-caption"}>
        {value ?? ((href || onClick) && <ChevronRight size={20} />)}
      </span>
    </>
  );
  const className = `flex min-h-(--control-lg) w-full items-center gap-3 bg-card ${size === "lg" ? "min-h-14 px-4 py-2" : "p-3"} text-left ${variant === "compact" ? "rounded-lg" : "rounded-xl"}`;
  if (href)
    return (
      <a href={href} className={className}>
        {content}
      </a>
    );
  if (onClick)
    return (
      <button
        ref={ref}
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={onClick}
        className={className}
      >
        {content}
      </button>
    );
  return <div className={className}>{content}</div>;
}
