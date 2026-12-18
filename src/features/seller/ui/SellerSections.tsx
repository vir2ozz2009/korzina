// Structure from MagicPath revision 484554752538058752.
import { ChevronRight } from "lucide-react";
import type React from "react";
import { Card } from "../../../ui/Card";
import { IconSquare } from "../../../ui/IconSquare";
import { ListItem } from "../../../ui/ListItem";
export function Row({
  title,
  Icon,
  value,
  subtitle,
  onClick,
  tone = "primary",
  arrow = true,
  disabled = false,
}: {
  title: string;
  Icon?: React.ElementType;
  value?: React.ReactNode;
  subtitle?: string;
  onClick?: () => void;
  tone?: "primary" | "neutral" | "success" | "danger";
  arrow?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={"smm-row " + (tone === "danger" ? "smm-danger" : "")}>
      <ListItem
        title={title}
        subtitle={subtitle}
        variant="plain"
        icon={
          Icon && (
            <IconSquare tone={tone}>
              <Icon size={20} />
            </IconSquare>
          )
        }
        value={
          value !== undefined ? (
            <span className="flex items-center gap-1 tabular-nums">
              {value}
              {arrow && <ChevronRight size={18} aria-hidden />}
            </span>
          ) : !arrow ? (
            <span />
          ) : undefined
        }
        onClick={onClick}
        disabled={disabled}
      />
    </div>
  );
}
export function Section({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={"smm-section " + className}>
      {title && <h2 className="text-title-3">{title}</h2>}
      {children}
    </Card>
  );
}
