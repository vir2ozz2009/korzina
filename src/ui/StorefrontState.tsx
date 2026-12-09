import { EmptyState } from "./EmptyState";
import { SkeletonTile } from "./SkeletonTile";
export function StorefrontState({ state, onRetry }: { state: "loading" | "empty" | "error"; onRetry?: () => void }) {
  if (state === "loading")
    return (
      <div role="status" aria-label="Загрузка товаров" className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <SkeletonTile />
          <SkeletonTile />
          <SkeletonTile />
          <SkeletonTile />
        </div>
      </div>
    );
  return (
    <EmptyState
      title={state === "empty" ? "Товары скоро появятся" : "Не удалось загрузить"}
      description={
        state === "empty"
          ? "Загляните чуть позже — здесь появятся товары."
          : "Проверьте соединение и попробуйте ещё раз."
      }
      action={state === "error" ? "Повторить" : undefined}
      onAction={onRetry}
    />
  );
}
