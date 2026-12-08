import { useRef } from "react";
import { Screen } from "../../../../app/shell/Screen";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { HttpError } from "../../../../shared/http-error";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";
import { ListItem } from "../../../../ui/ListItem";
import { BroadcastEntry, BroadcastScreen } from "../../../broadcasts";
import { SellerCashbackEntry } from "../../../cashback";
import { SellerFavoriteEntry } from "../../../favorite-product";
import { ReferralSellerLink } from "../../../referrals";
import { RegularSellerEntry } from "../../../regular-orders";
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
        header={<Header title={login ? "Вход" : "Продвижение"} />}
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
      <Screen template="list" header={<Header title="Продвижение" />}>
        {(current.role === "owner" || current.permissions.includes("publish")) && (
          <BroadcastEntry open={() => nav.open("/seller/promotions/broadcasts", { store: current.slug })} />
        )}
        {(current.role === "owner" || current.teamRole === "manager") && (
          <SellerCashbackEntry
            store={current.slug}
            account={cabinet.data?.telegramId ?? ""}
            open={() => nav.open("/seller/cashback")}
          />
        )}
        {(current.role === "owner" || current.teamRole === "manager") && (
          <SellerFavoriteEntry
            store={current.slug}
            account={cabinet.data?.telegramId ?? ""}
            open={() => nav.open("/seller/favorite-product", { store: current.slug })}
          />
        )}
        {(current.role === "owner" || current.teamRole === "manager") && (
          <RegularSellerEntry
            store={current.slug}
            account={cabinet.data?.telegramId ?? ""}
            open={() => nav.open("/seller/regular-orders", { store: current.slug })}
          />
        )}
        {(current.role === "owner" || current.teamRole === "manager") && (
          <ReferralSellerLink
            store={current.slug}
            account={cabinet.data?.telegramId ?? ""}
            open={() => nav.open("/seller/referrals", { store: current.slug })}
          />
        )}
        <Card>Акции недоступны для этого магазина или вашей роли.</Card>
        {(current.role === "owner" || current.teamRole === "manager") && (
          <ListItem title="Личные предложения" onClick={() => nav.openCustomer("/seller/personal-offers")} />
        )}
      </Screen>
    );
  return (
    <PromoWorkspace
      key={`${current.id}:${cabinet.data?.telegramId}`}
      store={current.slug}
      account={cabinet.data?.telegramId ?? ""}
      permissions={current.permissions}
      cashbackAllowed={current.role === "owner" || current.teamRole === "manager"}
      zone={current.timeZone ?? defaultShopTimeZone}
    />
  );
}
