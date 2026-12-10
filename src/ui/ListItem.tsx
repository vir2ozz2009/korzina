import { ChevronRight } from "lucide-react";
import type { ReactNode, Ref } from "react";
export interface ListItemProps {
  title: string;
  "data-favorite-trigger"?: string;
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
  variant?: "card" | "compact" | "plain";
}
export function ListItem({
  title,
  "data-favorite-trigger": favoriteTrigger,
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
      {icon && <span className={`shrink-0 ${variant === "plain" ? "text-primary-text" : ""}`}>{icon}</span>}
      <span className={`min-w-0 flex-1 ${variant === "plain" ? "grid gap-0.75" : ""}`}>
        <span className={`block ${size === "lg" ? "text-body-lg" : "text-label"} wrap-anywhere`}>{title}</span>
        {description && <span className="block text-caption text-muted-foreground">{description}</span>}
        {subtitle && <span className="block text-small text-muted-foreground">{subtitle}</span>}
      </span>
      <span
        className={
          variant === "plain"
            ? "text-muted-foreground"
            : variant === "compact"
              ? "text-caption text-primary-strong"
              : "text-caption"
        }
      >
        {value ?? ((href || onClick) && <ChevronRight size={variant === "plain" ? 22 : 20} />)}
      </span>
    </>
  );
  const className =
    variant === "plain"
      ? "flex min-h-11 w-full items-center gap-2.5 text-left"
      : `flex min-h-(--control-lg) w-full items-center gap-3 bg-card ${size === "lg" ? "min-h-14 px-4 py-2" : "p-3"} text-left ${variant === "compact" ? "rounded-lg" : "rounded-xl"}`;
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
        data-favorite-trigger={favoriteTrigger}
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
