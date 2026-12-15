export function StatTile({ label, count, onClick }: { label: string; count: string | number; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type="button"
      className="sh-stat-tile flex min-h-15 min-w-0 flex-col items-start gap-0.5 rounded-md bg-input px-3 py-1 text-left [&>span]:text-foreground-body"
      aria-label={`${label}: ${count}`}
      onClick={onClick}
    >
      <b className="text-title-1 tabular-nums">{count}</b>
      <span className="text-label">{label}</span>
    </Tag>
  );
}
