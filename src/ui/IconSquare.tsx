import type { ReactNode } from "react";

const tones = {
  primary: "bg-primary-soft text-primary-strong",
  plain: "bg-input text-foreground",
  neutral: "bg-status-neutral text-status-neutral-foreground",
  success: "bg-status-success text-status-success-foreground",
  warning: "bg-status-warning text-status-warning-foreground",
  danger: "bg-status-danger text-status-danger-foreground",
};
export function IconSquare({ children, tone = "primary" }: { children: ReactNode; tone?: keyof typeof tones }) {
  return (
    <span
      aria-hidden="true"
      className={`sh-icon-square flex size-10 shrink-0 items-center justify-center rounded-sm ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
