import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronDown, MessageCircle } from "lucide-react";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { SellerTabs } from "../../../app/shell/SellerTabs";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { IconButton } from "../../../ui/IconButton";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { SellerChatButton } from "../../order-chat";
import { useCabinet, useSellerLogout } from "../api";
import { CabinetLogin } from "./CabinetLogin";
import { CabinetMore } from "./CabinetMore";
import { ReconnectStaffBot } from "./team/ReconnectStaffBot";

const WorkdaySummary = lazy(() =>
  import("./workday/WorkdaySummary").then((module) => ({ default: module.WorkdaySummary })),
);

export function CabinetScreen() {
  const { pathname, search } = useRouterState({ select: (state) => state.location });
  const store = typeof search.store === "string" ? search.store : undefined;
  const query = useCabinet(store);
  const automaticLoginAttempted = useRef(false);
  const logout = useSellerLogout();
  const refetch = query.refetch;
  const refresh = useCallback(() => void refetch(), [refetch]);
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<"shops" | "logout">();
  const more = pathname === "/seller/more";
  const profile = pathname === "/seller/profile";
  const current = query.data?.current;
  const title = profile ? "Профиль продавца" : more ? "Ещё" : (current?.name ?? "Кабинет продавца");
  const needsLogin = query.error instanceof HttpError && query.error.status === 401;
  const denied = query.error instanceof HttpError && query.error.status === 403;
  return (
    <Screen
      template={pathname === "/seller" ? "home" : "form"}
      contentClassName={pathname === "/seller" ? "px-0! pt-0!" : undefined}
      after={
        query.data && !query.isError ? (
          <SellerTabs store={current?.slug} permissions={current?.permissions} promotions={current?.promotions} />
        ) : undefined
      }
      header={
        <Header
          title={needsLogin ? "Вход" : pathname === "/seller" && current ? "Главная" : title}
          sellerShop={query.isError ? null : (current ?? null)}
          extraActions={
            !query.isError && current?.permissions?.includes("chat") ? (
              <SellerChatButton store={current.slug} />
            ) : undefined
          }
          actions={
            query.data &&
            !query.isError &&
            query.data.shops.length > 1 &&
            !profile && (
              <IconButton aria-label="Выбрать магазин" onClick={() => setSheet("shops")}>
                <ChevronDown size={20} />
              </IconButton>
            )
          }
        />
      }
    >
      {needsLogin ? (
        <CabinetLogin store={store} ready={refresh} automaticLoginAttempted={automaticLoginAttempted} />
      ) : denied ? (
        <EmptyState
          title="Нет доступа к магазину"
          action="Мои магазины"
          onAction={() => void navigate({ to: "/seller", search: { shop: search.shop } })}
        />
      ) : (
        <QueryBoundary query={query} template="form">
          {({ telegramId, current: shop, shops }) => (
            <>
              {shop && !profile && <ReconnectStaffBot store={shop.slug} />}
              {profile ? (
                <ListItem
                  title="Telegram"
                  subtitle={`ID ${telegramId}`}
                  value="Подключён"
                  icon={<MessageCircle size={21} />}
                />
              ) : more ? (
                <CabinetMore shop={shop} onLogout={() => setSheet("logout")} />
              ) : shop ? (
                <Suspense fallback={null}>
                  <WorkdaySummary
                    key={`${shop.id}:${telegramId}:${shop.status}:${shop.permissions.join(",")}`}
                    shop={shop}
                    account={telegramId}
                  />
                </Suspense>
              ) : (
                <Card>
                  <EmptyState title="Магазина пока нет — обратитесь к администратору" />
                </Card>
              )}
              {sheet === "shops" && (
                <Sheet
                  open
                  title="Магазины"
                  onOpenChange={(open) => {
                    if (!open) setSheet(undefined);
                  }}
                >
                  {shops.map((item) => (
                    <ListItem
                      key={item.id}
                      title={item.name}
                      subtitle={item.storefrontUrl}
                      value={item.id === current?.id ? "Выбран" : undefined}
                      onClick={() => {
                        setSheet(undefined);
                        void navigate({ to: "/seller", search: { ...search, store: item.slug } });
                      }}
                    />
                  ))}
                </Sheet>
              )}
              {sheet === "logout" && (
                <Sheet
                  open
                  title="Выйти из кабинета?"
                  onOpenChange={(open) => {
                    if (!open && !logout.isPending) setSheet(undefined);
                  }}
                >
                  <p className="text-body">Чтобы снова войти, откройте кабинет через Telegram.</p>
                  {logout.error && <p role="alert">{logout.error.message}</p>}
                  <Button
                    full
                    loading={logout.isPending}
                    onClick={() =>
                      logout.mutate(undefined, {
                        onSuccess: () => {
                          setSheet(undefined);
                          void navigate({ to: "/", search: { shop: search.shop }, replace: true });
                        },
                      })
                    }
                  >
                    Выйти
                  </Button>
                  <Button full variant="secondary" disabled={logout.isPending} onClick={() => setSheet(undefined)}>
                    Отмена
                  </Button>
                </Sheet>
              )}
            </>
          )}
        </QueryBoundary>
      )}
    </Screen>
  );
}
