import { SkeletonBlock } from "./SkeletonBlock";
import { SkeletonText } from "./SkeletonText";
export function SkeletonTile() {
  return (
    <div aria-hidden className="overflow-hidden rounded-xl bg-card">
      <SkeletonBlock className="aspect-square w-full" />
      <div className="grid gap-1 px-2.5 pt-2 pb-1.5">
        <SkeletonBlock className="h-6.5 w-2/3" />
        <div className="h-[calc(2*var(--text-caption--line-height))] space-y-1">
          <SkeletonText size="caption" />
          <SkeletonText size="caption" short />
        </div>
        <div className="flex h-11 items-center">
          <SkeletonText size="caption" short />
        </div>
      </div>
    </div>
  );
}
