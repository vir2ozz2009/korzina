import "./seller-work.css";
export function StatTile({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <button type="button" className="sh-stat-tile" aria-label={`${label}: ${count}`} onClick={onClick}>
      <b className="text-title-1 tabular-nums">{count}</b>
      <span className="text-label">{label}</span>
    </button>
  );
}
