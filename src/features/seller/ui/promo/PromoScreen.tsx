import { useRef } from "react";
import { Screen } from "../../../../app/shell/Screen";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { HttpError } from "../../../../shared/http-error";
import { sellerShowcase } from "../../../../shared/showcase";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";

import { BroadcastScreen } from "../../../broadcasts";

import { useCabinet } from "../../api";
import { CabinetLogin } from "../CabinetLogin";
import { useCatalogNav } from "../catalog/navigation";
import { PromoWorkspace } from "./PromoWorkspace";

export function PromoScreen() {
  const nav = useCatalogNav();
  return nav.location.pathname.endsWith("/broadcasts") ? <BroadcastScreen /> : <PromotionScreen />;
}
function PromotionScreen() {
  const nav = useCatalogNav();
  const store = nav.params.get("store") ?? undefined;
  const cabinet = useCabinet(store);
  const current = cabinet.data?.current;
  const tried = useRef(false);
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  if (!current)
    return (
      <Screen
        template="list"
        header={<Header title={login ? "Вход" : "Акции"} />}
        state={
          login
            ? undefined
            : {
                query: { ...cabinet, data: cabinet.data ? [] : undefined },
              }
        }
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (!current.promotions)
    return (
      <Screen template="list" header={<Header title="Акции" />}>
        <Card>Акции не подключены для магазина</Card>
      </Screen>
    );
  return (
    <PromoWorkspace
      key={`${current.id}:${cabinet.data?.telegramId}`}
      store={current.slug}
      account={cabinet.data?.telegramId ?? ""}
      permissions={current.permissions}
      cashbackAllowed={!sellerShowcase && (current.role === "owner" || current.teamRole === "manager")}
      zone={current.timeZone ?? defaultShopTimeZone}
    />
  );
}
