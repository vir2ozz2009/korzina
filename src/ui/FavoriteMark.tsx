import { Star } from "lucide-react";
export function FavoriteMark() {
  return (
    <span
      aria-hidden="true"
      className="favorite-mark inline-grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-strong"
    >
      <Star size={20} fill="currentColor" strokeWidth={1.7} />
    </span>
  );
}
