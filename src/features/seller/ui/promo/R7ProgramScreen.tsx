import { useRef } from "react";
import { Screen } from "../../../../app/shell/Screen";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { HttpError } from "../../../../shared/http-error";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";
import { SellerCashbackScreen } from "../../../cashback";
import { FavoriteSettingsScreen } from "../../../favorite-product";
import { useCabinet } from "../../api";
import { CabinetLogin } from "../CabinetLogin";
import { useCatalogNav } from "../catalog/navigation";
import { mechanics, type ProgramKey } from "./mechanics";
import { R7ProgramData } from "./R7ProgramData";
export function R7ProgramScreen() {
  const nav = useCatalogNav(),
    store = nav.params.get("store") ?? undefined,
    cabinet = useCabinet(store),
    tried = useRef(false);
  const id: ProgramKey = nav.location.pathname.endsWith("cashback")
    ? "cashback"
    : nav.location.pathname.endsWith("favorite-product")
      ? "favorite"
      : nav.location.pathname.endsWith("referrals")
        ? "friends"
        : "regular";
  if (nav.params.get("settings") === "1" && id === "cashback") return <SellerCashbackScreen />;
  if (nav.params.get("settings") === "1" && id === "favorite") return <FavoriteSettingsScreen />;
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401,
    current = cabinet.data?.current;
  if (!current)
    return (
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : mechanics[id].name} />}
        state={login ? undefined : { query: cabinet }}
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (current.role !== "owner" && current.teamRole !== "manager")
    return (
      <Screen
        template="form"
        header={<Header title={mechanics[id].name} onBack={() => nav.leave("/seller/promotions")} />}
      >
        <Card>Управляют владелец и управляющий</Card>
      </Screen>
    );
  return (
    <R7ProgramData
      key={`${current.slug}:${cabinet.data?.telegramId}:${id}`}
      id={id}
      store={current.slug}
      account={cabinet.data?.telegramId ?? ""}
      zone={current.timeZone ?? defaultShopTimeZone}
      publish={current.role === "owner" || current.permissions.includes("publish")}
    />
  );
}
