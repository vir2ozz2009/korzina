import { ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { usePublicReviews } from "../api";
import { PublicRow, RatingSummary, ReviewLoadError } from "./ReviewParts";

function PublicList({
  id,
  close,
  trigger,
}: {
  id: string;
  close: () => void;
  trigger: React.RefObject<HTMLElement | null>;
}) {
  const query = usePublicReviews(id, true),
    first = query.data?.pages[0];
  const items = [...new Map(query.data?.pages.flatMap((p) => p.items).map((r) => [r.id, r]) ?? []).values()];
  return (
    <Sheet
      open
      title="Оценки и отзывы"
      onOpenChange={(v) => {
        if (!v) close();
      }}
      returnFocus={trigger}
    >
      <div className="r143-stack flex min-w-0 flex-col gap-3 r143-public pb-2">
        {first && (
          <p className="text-title-2">
            <RatingSummary rating={first.rating} />
          </p>
        )}
        {query.isPending && <SkeletonBlock className="h-24" />}
        {query.isError && !query.isFetchNextPageError ? (
          <ReviewLoadError retry={() => void query.refetch()} />
        ) : (
          items.map((row) => <PublicRow key={row.id} row={row} />)
        )}
        {query.isFetchNextPageError && <ReviewLoadError next retry={() => void query.fetchNextPage()} />}
        {query.hasNextPage && !query.isFetchNextPageError && (
          <Button
            variant="secondary"
            full
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Показать ещё
          </Button>
        )}
      </div>
    </Sheet>
  );
}
export function ProductReviews({ id, comments = false }: { id: string; comments?: boolean }) {
  const query = usePublicReviews(id),
    data = query.data?.pages[0];
  const [open, setOpen] = useState(false),
    trigger = useRef<HTMLElement | null>(null);
  const show = (element: HTMLElement) => {
    trigger.current = element;
    setOpen(true);
  };
  if (query.isError) return comments ? <ReviewLoadError retry={() => void query.refetch()} /> : null;
  if (!data) return comments ? null : <SkeletonBlock className="h-10" />;
  if (!data.rating.enabled) return null;
  return (
    <>
      {comments ? (
        data.items.length > 0 && (
          <section className="r143-product-reviews r143-stack flex min-w-0 flex-col gap-3">
            <div className="r143-between flex min-w-0 items-center justify-between gap-3 [&>h3]:min-w-0 [&>h3]:flex-1">
              <h2 className="text-title-2">Отзывы</h2>
              <button
                type="button"
                className="r143-all-reviews inline-flex min-h-11 items-center gap-1.5 text-label text-primary-strong"
                onClick={(e) => show(e.currentTarget)}
              >
                Все отзывы ›
              </button>
            </div>
            {data.items.map((row) => (
              <PublicRow key={row.id} row={row} />
            ))}
          </section>
        )
      ) : (
        <div className="r143-rating [&>button]:flex [&>button]:min-h-11 [&>button]:w-full [&>button]:items-center [&>button]:justify-between [&>button]:gap-2 [&>button]:text-left [&>button]:font-semibold [&>p]:py-2 [&>p]:text-muted-foreground">
          {data.hasComments ? (
            <button type="button" onClick={(e) => show(e.currentTarget)} aria-label="Открыть оценки и отзывы">
              <RatingSummary rating={data.rating} />
              <ChevronRight size={20} />
            </button>
          ) : (
            <p>
              <RatingSummary rating={data.rating} />
            </p>
          )}
        </div>
      )}
      {open && <PublicList id={id} close={() => setOpen(false)} trigger={trigger} />}
    </>
  );
}
