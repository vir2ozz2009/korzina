import { useNavigate, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useRef } from "react";
import { Header } from "../../../../app/shell/Header";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { Screen } from "../../../../app/shell/Screen";
import { SellerTabs } from "../../../../app/shell/SellerTabs";
import { sellerHistory } from "../../../../app/shell/tab-history";
import { useBack } from "../../../../app/shell/useBack";
import { HttpError } from "../../../../shared/http-error";
import { EmptyState } from "../../../../ui/EmptyState";
import { ChatHeader, SellerChatButton } from "../../../order-chat";
import { useCabinet } from "../../api";
import { CabinetLogin } from "../CabinetLogin";

export function SellerOrdersShell({
  title,
  children,
  footer,
  onBack,
  tabs = true,
  chatNumber,
  className,
  r6 = false,
  actions,
  standalone = false,
}: {
  title: string;
  standalone?: boolean;
  r6?: boolean;
  actions?: ReactNode;
  children: (
    store: string,
    money: boolean,
    account: string,
    timeZone: string | undefined,
    orders: boolean,
    assembly: boolean,
  ) => ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  tabs?: boolean;
  chatNumber?: number;
  className?: string;
}) {
  const search = useRouterState({ select: (state) => state.location.search });
  const href = useRouterState({ select: (state) => state.location.href });
  useEffect(() => {
    if (!tabs) sellerHistory.visit(href);
  }, [tabs, href]);
  const store = typeof search.store === "string" ? search.store : undefined;
  const cabinet = useCabinet(store);
  const refetch = cabinet.refetch;
  const refresh = useCallback(() => void refetch(), [refetch]);
  const tried = useRef(false);
  const navigate = useNavigate();
  const back = useBack();
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  const denied = cabinet.error instanceof HttpError && cabinet.error.status === 403;
  const current = cabinet.data?.current;
  const content = current ? (
    children(
      current.slug,
      current.role === "owner" || current.permissions.includes("payments"),
      cabinet.data?.telegramId ?? "",
      current.timeZone ?? undefined,
      current.role === "owner" || current.permissions.includes("orders"),
      current.role === "owner" || current.permissions.includes("assembly"),
    )
  ) : (
    <EmptyState title="Заказы недоступны" />
  );
  if (standalone && current && !cabinet.isError) return <>{content}</>;
  return (
    <Screen
      className={`${className ?? ""} ${r6 ? "r6-canvas" : ""}`}
      contentClassName={chatNumber ? "r5-chat-content" : r6 ? "r6-content" : undefined}
      header={
        chatNumber && !cabinet.isError && cabinet.data?.current ? (
          <ChatHeader number={chatNumber} store={cabinet.data.current.slug} />
        ) : (
          <Header
            title={login ? "Вход" : title}
            actions={r6 ? (actions ?? <span />) : undefined}
            background={r6 ? "card" : undefined}
            extraActions={
              !actions && !cabinet.isError && cabinet.data?.current?.permissions?.includes("chat") ? (
                <SellerChatButton store={cabinet.data.current.slug} />
              ) : undefined
            }
            onBack={!login ? (onBack ?? (search.back ? back : undefined)) : undefined}
            sellerShop={cabinet.isError ? null : (cabinet.data?.current ?? null)}
          />
        )
      }
      template="list"
      after={
        tabs && cabinet.data?.current && !cabinet.isError ? (
          <SellerTabs
            store={cabinet.data.current.slug}
            permissions={cabinet.data.current.permissions}
            promotions={cabinet.data.current.promotions}
          />
        ) : undefined
      }
      footer={footer}
    >
      {login ? (
        <CabinetLogin store={store} ready={refresh} automaticLoginAttempted={tried} />
      ) : denied ? (
        <EmptyState
          title="Нет доступа к магазину"
          action="Мои магазины"
          onAction={() => void navigate({ to: "/seller" })}
        />
      ) : (
        <QueryBoundary query={cabinet} template="list">
          {() => content}
        </QueryBoundary>
      )}
    </Screen>
  );
}
