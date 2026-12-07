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
export function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  if (!onChange)
    return (
      <span
        role="img"
        className="r143-stars inline-flex shrink-0 items-center gap-0.5 text-primary-strong"
        aria-label={`${value} из 5`}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <RatingStar
            key={n}
            size={16}
            filled={n <= value}
            className={n <= value ? "" : "r143-star-empty text-subtle-foreground"}
          />
        ))}
      </span>
    );
  return (
    <fieldset className="r143-star-field m-0 border-0 p-0" aria-label="Ваша оценка">
      {" "}
      <div
        role="radiogroup"
        aria-label="Ваша оценка"
        className="r143-star-input flex gap-1.5 [&>label]:relative [&>label]:grid [&>label]:size-12 [&>label]:cursor-pointer [&>label]:place-items-center [&>label]:text-primary-strong [&>label:has(input:focus-visible)]:rounded-xs [&>label:has(input:focus-visible)]:outline-2 [&>label:has(input:focus-visible)]:outline-ring [&_input]:absolute [&_input]:inset-0 [&_input]:size-full [&_input]:cursor-pointer [&_input]:opacity-0"
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}>
            <input
              type="radio"
              name="review-stars"
              checked={value === n}
              value={n}
              onChange={() => onChange(n)}
              aria-label={`${n} из 5`}
            />
            <RatingStar size={30} filled={n <= value} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
