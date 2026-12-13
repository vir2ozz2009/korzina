import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
export function Header({
  title,
  subtitle,
  leading,
  onTitleClick,
  onBack,
  telegram = false,
  actions,
  headingLevel = 2,
  background = "card",
  titleClassName,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  onTitleClick?: () => void;
  titleClassName?: string;
  onBack?: () => void;
  telegram?: boolean;
  actions?: ReactNode;
  headingLevel?: 1 | 2;
  background?: "card" | "background";
}) {
  const Title = headingLevel === 1 ? "h1" : "h2";
  return (
    <header className={`flex min-h-18 items-center gap-3 p-3 ${background === "card" ? "bg-card" : "bg-background"}`}>
      {onBack && !telegram && (
        <IconButton aria-label="Назад" onClick={onBack}>
          <ArrowLeft size={22} />
        </IconButton>
      )}
      {leading}
      {subtitle ? (
        <div className="header-copy min-w-0 flex-1">
          {" "}
          <Title
            className={`min-w-0 flex-1 truncate ${titleClassName ?? (headingLevel === 1 ? "text-title-1" : "text-title-3")}`}
          >
            {onTitleClick ? (
              <button type="button" className="min-h-6 w-full text-left" onClick={onTitleClick}>
                {title}
              </button>
            ) : (
              title
            )}
          </Title>
          <p className="text-small text-muted-foreground">{subtitle}</p>
        </div>
      ) : (
        <Title
          className={`min-w-0 flex-1 truncate ${titleClassName ?? (headingLevel === 1 ? "text-title-1" : "text-title-3")}`}
        >
          {onTitleClick ? (
            <button type="button" className="min-h-6 w-full text-left" onClick={onTitleClick}>
              {title}
            </button>
          ) : (
            title
          )}
        </Title>
      )}
      {actions}
    </header>
  );
}
