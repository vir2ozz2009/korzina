import type { ReactNode } from "react";
import { Button } from "./Button";

// Composition from approved 14.5q revision 481098773230149632.
export function QuickChip({
  icon,
  children,
  onClick,
  id,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
  id?: string;
}) {
  return (
    <Button
      data-rail-item={id}
      variant="secondary"
      className="q145-chip"
      icon={<span aria-hidden="true">{icon}</span>}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
