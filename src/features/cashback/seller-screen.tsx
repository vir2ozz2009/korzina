import { useRef } from "react";
import { Screen } from "../../app/shell/Screen";
import type { Permission } from "../../shared/contracts/auth";
import { HttpError } from "../../shared/http-error";
import { Card } from "../../ui/Card";
import { Header } from "../../ui/Header";
import { CabinetLogin, useCabinet, useCatalogNav } from "../seller";
import { useSellerCashback } from "./seller-api";
import { SellerCashbackEditor } from "./seller-editor";

export function SellerCashbackScreen() {
  const nav = useCatalogNav();
  const store = nav.params.get("store") ?? undefined;
  const cabinet = useCabinet(store);
  const current = cabinet.data?.current;
  const tried = useRef(false);
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  if (!current)
    return (
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : "Кэшбэк"} />}
        state={login ? undefined : { query: { ...cabinet, data: cabinet.data ? [] : undefined } }}
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (current.role !== "owner" && current.teamRole !== "manager")
    return (
      <Screen template="form" header={<Header title="Кэшбэк" onBack={() => nav.leave("/seller/promotions")} />}>
        <Card>Нет доступа. Настройки доступны владельцу и управляющему.</Card>
      </Screen>
    );
  return (
    <SellerCashbackData
      key={`${current.id}:${cabinet.data?.telegramId}`}
      store={current.slug}
      account={cabinet.data?.telegramId ?? ""}
      permissions={current.role === "owner" ? undefined : current.permissions}
    />
  );
}
function SellerCashbackData({
  store,
  account,
  permissions,
}: {
  store: string;
  account: string;
  permissions?: Permission[];
}) {
  const query = useSellerCashback(store, account);
  const nav = useCatalogNav(store);
  const denied = query.error instanceof HttpError && [401, 403].includes(query.error.status);
  if (!query.data || denied)
    return (
      <Screen
        template="form"
        header={<Header title="Кэшбэк" onBack={() => nav.leave("/seller/promotions")} />}
        state={{ query }}
      >
        {null}
      </Screen>
    );
  return <SellerCashbackEditor store={store} account={account} program={query.data} permissions={permissions} />;
}
