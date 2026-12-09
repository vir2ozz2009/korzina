const tones = {
  solid: "bg-primary text-primary-foreground",
  soft: "bg-primary-soft text-primary-strong",
  warning: "bg-status-warning text-status-warning-foreground",
  danger: "bg-status-danger text-status-danger-foreground",
};
export function CountBadge({ count, tone }: { count: number; tone: keyof typeof tones }) {
  return (
    <span
      className={`sh-count inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-pill px-2 text-label tabular-nums ${tones[tone]}`}
      aria-hidden="true"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
