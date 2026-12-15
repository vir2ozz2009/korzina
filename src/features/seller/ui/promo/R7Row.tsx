import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../../../ui/Button";
import { IconSquare } from "../../../../ui/IconSquare";
import { StatusPill } from "../../../../ui/StatusPill";
import { Switch } from "../../../../ui/Switch";
import { type Key, mechanics } from "./mechanics";
export function MechanicMark({ id, on = false }: { id: Key; on?: boolean }) {
  const Icon = mechanics[id].icon;
  return (
    <IconSquare tone={on ? "primary" : "plain"}>
      <Icon
        size={22}
        {...(id === "cashback"
          ? { className: "size-5.5 rounded-none bg-transparent p-0!" }
          : id === "favorite"
            ? { className: "text-primary-text" }
            : {})}
      />
    </IconSquare>
  );
}
export function R7Row({
  id,
  title,
  subtitle,
  on,
  open,
  toggle,
  action,
  count,
  draft,
  disabled,
  reason,
  enabledRow = false,
  compact = false,
}: {
  id: Key;
  title?: string;
  subtitle?: ReactNode;
  on?: boolean;
  open: () => void;
  toggle?: () => void;
  action?: string;
  count?: string;
  draft?: boolean;
  disabled?: boolean;
  reason?: string;
  enabledRow?: boolean;
  compact?: boolean;
}) {
  const label = title ?? mechanics[id].name;
  const right = toggle ? (
    <Switch label="" aria-label={label} checked={!!on} disabled={disabled} onChange={toggle} />
  ) : draft ? (
    <button type="button" onClick={open} disabled={disabled}>
      <StatusPill>Черновик</StatusPill>
    </button>
  ) : count ? (
    <button type="button" className="r7-count" disabled={disabled} onClick={open}>
      {count}
      <ChevronRight size={16} />
    </button>
  ) : (
    <Button variant="soft" disabled={disabled} onClick={open}>
      {action ?? "Создать"}
    </Button>
  );
  return (
    <div className={enabledRow ? "r7-enabled-row" : "r7-option r8-option"} data-mechanic={id}>
      <MechanicMark id={id} on={on} />
      <button
        type="button"
        className="r7-copy r7-open"
        onClick={open}
        disabled={disabled}
        title={label}
        aria-label={label}
      >
        <strong>{compact ? <span className="r7-row-title">{label}</span> : label}</strong>
        <small>{reason ?? subtitle ?? mechanics[id].benefit}</small>
      </button>
      {enabledRow ? right : <span className="r7-action">{right}</span>}
    </div>
  );
}
