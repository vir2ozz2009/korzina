import { type LucideProps, Star } from "lucide-react";

// One star geometry for ratings, actions and the labelled favourite marker.
export function RatingStar({
  filled = false,
  ...props
}: LucideProps & {
  filled?: boolean;
}) {
  return <Star aria-hidden="true" {...props} fill={filled ? "currentColor" : "none"} />;
}
