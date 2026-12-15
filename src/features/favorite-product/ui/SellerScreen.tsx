import { useRef } from "react";
import { Screen } from "../../../app/shell/Screen";
import type { Permission } from "../../../shared/contracts/auth";
import type { SellerFavoriteProgram } from "../../../shared/contracts/favorite-product";
import { HttpError } from "../../../shared/http-error";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { CabinetLogin, useCabinet, useCatalogNav } from "../../seller";
import { useProgram } from "../seller-api";
import { Feedback } from "./Feedback";
import { SellerEditor } from "./SellerEditor";
export function SellerScreen() {
  const nav = useCatalogNav(),
    slug = nav.params.get("store") ?? undefined,
    cabinet = useCabinet(slug),
    current = cabinet.data?.current,
    tried = useRef(false);
  if (!current || !cabinet.data || cabinet.error) {
    const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
    return (
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : "Любимый товар"} />}
        state={!login ? { query: cabinet } : undefined}
      >
        {login && <CabinetLogin store={slug} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  }
  if (current.role !== "owner" && current.teamRole !== "manager")
    return (
      <Screen template="form" header={<Header title="Любимый товар" />}>
        <Card>Нет доступа. Настройки доступны владельцу и управляющему.</Card>
      </Screen>
    );
  return (
    <ProgramData
      key={`${current.id}:${cabinet.data.telegramId}`}
      store={current.slug}
      account={cabinet.data.telegramId}
      permissions={current.role === "owner" ? undefined : current.permissions}
    />
  );
}
type Identity = { store: string; account: string; permissions?: Permission[] };
function ProgramData(props: Identity) {
  const q = useProgram(props.store, props.account),
    nav = useCatalogNav(props.store);
  return q.data && !q.error ? (
    <SellerEditor {...props} initial={q.data} />
  ) : (
    <Screen template="form" header={<Header title="Любимый товар" onBack={() => nav.leave("/seller/promotions")} />}>
      {q.error ? (
        <Feedback error={q.error} retry={() => void q.refetch()} />
      ) : (
        <Card aria-busy="true">Загружаем программу…</Card>
      )}
    </Screen>
  );
}

export type EditorProps = Identity & { initial: SellerFavoriteProgram; back?: () => void };
