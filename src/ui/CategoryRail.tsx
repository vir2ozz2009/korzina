import type { ReactNode } from "react";

/** Горизонтальная лента карточек категорий; часть следующей карточки подсказывает прокрутку. */
export function CategoryRail({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 [container-type:inline-size]">
      <nav
        aria-label="Категории"
        className="flex items-start gap-(--category-gap) overflow-x-auto overscroll-x-contain [scrollbar-width:none] *:w-(--category-card) *:shrink-0 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </nav>
    </div>
  );
}
