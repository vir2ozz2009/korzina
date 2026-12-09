import type { ReactNode } from "react";

export function IconSquare({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xs bg-primary-soft text-primary-strong">
      {children}
    </span>
  );
}
