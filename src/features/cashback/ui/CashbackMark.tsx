export function CashbackMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      className={`shrink-0 rounded-pill bg-primary-soft p-1 text-primary-text ${className}`}
    >
      <path
        d="M26 13a11 11 0 1 0-1 10M26 7v6h-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15.5" cy="16.5" r="4.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M15.5 14v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
