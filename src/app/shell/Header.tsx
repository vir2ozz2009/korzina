import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Header as KitHeader } from "../../ui/Header";
import { StoreLogo } from "../../ui/StoreLogo";
import { bootstrap } from "../bootstrap";
import { useBack } from "./useBack";

export function Header({
  title,
  subtitle,
  leading,
  onTitleClick,
  actions,
  extraActions,
  onBack,
  sellerShop,
  catalog = false,
  headingLevel,
  background,
  titleClassName,
  hideBack,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  onTitleClick?: () => void;
  titleClassName?: string;
  hideBack?: boolean;
  actions?: ReactNode;
  extraActions?: ReactNode;
  onBack?: () => void;
  sellerShop?: { name: string; storefrontUrl: string } | null;
  catalog?: boolean;
  headingLevel?: 1 | 2;
  background?: "card" | "background";
}) {
  const back = useBack();
  const root = useRouterState({ select: (state) => state.matches.at(-1)?.staticData.root ?? false });
  const seller = useRouterState({ select: (state) => state.location.pathname.startsWith("/seller") });
  return (
    <div className="r1-header [&_header]:h-(--screen-header-height)">
      <KitHeader
        title={title}
        subtitle={subtitle}
        leading={leading}
        onTitleClick={onTitleClick}
        titleClassName={titleClassName}
        background={background ?? (catalog ? "card" : "background")}
        headingLevel={headingLevel ?? (catalog ? 1 : 2)}
        actions={
          <>
            {extraActions}
            {actions ??
              (!catalog && seller && sellerShop !== null && (
                <a
                  href={sellerShop?.storefrontUrl ?? "/"}
                  className="flex size-11 shrink-0 items-center justify-center"
                  aria-label="На главную"
                >
                  <StoreLogo name={sellerShop?.name ?? bootstrap?.name ?? "Магазин"} />
                </a>
              ))}
          </>
        }
        onBack={onBack ?? (root ? undefined : back)}
        telegram={hideBack || !!window.Telegram?.WebApp}
      />
    </div>
  );
}
