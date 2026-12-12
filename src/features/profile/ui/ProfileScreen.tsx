import { useNavigate } from "@tanstack/react-router";
import {
  BriefcaseBusiness,
  Heart,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Send,
  ShieldCheck,
  Ticket,
  User,
} from "lucide-react";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { HttpError } from "../../../shared/http-error";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Avatar } from "../../../ui/Avatar";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { useOpenAdmin } from "../../admin";
import { CashbackProfileLink } from "../../cashback";
import { ContactSheet, PhoneExit, startContactLogin, useContact } from "../../contact";
import { FavoriteProfileLink } from "../../favorite-product";
import { ReferralProfileLink } from "../../referrals";
import { RegularProfile } from "../../regular-orders";
import { useEnterCabinet } from "../../seller";
import { useLogout, usePersonalOffers, useProfile, useProfilePublicOffers } from "../api";

export function ProfileScreen() {
  const contact = useContact();
  const active = Boolean(contact.data?.phone || contact.data?.telegramLinked);
  const profile = useProfile(active);
  const offers = usePersonalOffers(active);
  const publicOffers = useProfilePublicOffers(active);
  const logout = useLogout();
  const seller = useEnterCabinet();
  const admin = useOpenAdmin();
  const [sheet, setSheet] = useState<"telegram" | "link" | "logout">();
  const navigate = useNavigate();
  const close = () => setSheet(undefined);
  return (
    <Screen template="form" header={<Header title="Профиль" />} contentClassName="r1-profile">
      <QueryBoundary query={contact} template="form">
        {() =>
          active ? (
            <QueryBoundary query={profile} template="form">
              {(person) => (
                <>
                  <Card className="flex items-center gap-3">
                    <Avatar name={person.name || "Покупатель"} />
                    <div>
                      <h2 className="text-title-2">{person.name || "Имя не указано"}</h2>
                      <p className="text-small text-muted-foreground">
                        {person.telegramLinked ? "Telegram подключён" : "Вошли по номеру на этом устройстве"}
                      </p>
                      {!person.telegramLinked && person.phone && <p>{person.phone}</p>}
                    </div>
                  </Card>
                  <ListItem
                    title="Сообщения"
                    icon={<MessageCircle size={22} aria-hidden />}
                    onClick={() => void navigate({ to: "/chats" })}
                  />
                  <ListItem
                    title="Мои заказы"
                    icon={<Package size={22} />}
                    onClick={() => void navigate({ to: "/orders", search: buyerOrderSearch })}
                  />
                  <ListItem
                    title="Избранное"
                    icon={<Heart size={22} />}
                    onClick={() => void navigate({ to: "/favorites" })}
                  />
                  {bootstrap?.features.promotions &&
                    (!offers.isSuccess ||
                      !publicOffers.isSuccess ||
                      offers.data?.pages.some((page) => page.items.length > 0) ||
                      !!publicOffers.data?.pages.some((page) => page.items.length > 0)) && (
                      <ListItem
                        title="Ваши доступные предложения"
                        icon={<Ticket size={22} />}
                        onClick={() => void navigate({ to: "/profile/offers" })}
                      />
                    )}
                  <ListItem
                    title="Мои данные"
                    icon={<User size={22} />}
                    onClick={() => void navigate({ to: "/profile/data" })}
                  />
                  <FavoriteProfileLink />
                  <CashbackProfileLink confirmed={person.telegramLinked} />
                  <ReferralProfileLink />
                  {person.telegramLinked && <RegularProfile />}
                  <ListItem
                    title="Мои адреса"
                    icon={<MapPin size={22} />}
                    onClick={() => void navigate({ to: "/profile/addresses" })}
                  />
                  {!person.telegramLinked && (
                    <ListItem
                      title="Подключить Telegram"
                      icon={<Send size={22} />}
                      onClick={() => {
                        startContactLogin("link");
                        setSheet("link");
                      }}
                    />
                  )}
                  {person.sellerCabinet && (
                    <ListItem
                      title="Кабинет продавца"
                      icon={<BriefcaseBusiness size={22} />}
                      onClick={() => {
                        if (seller.isPending) return;
                        seller.mutate(undefined, {
                          onSuccess: () =>
                            void navigate({
                              to: "/seller",
                              search: (current) => ({ shop: current.shop, store: bootstrap?.slug }),
                            }),
                        });
                      }}
                    />
                  )}
                  {person.platformAdmin && (
                    <ListItem
                      title="Админка"
                      icon={<ShieldCheck size={22} />}
                      onClick={() => {
                        if (admin.isPending) return;
                        const open = () => void navigate({ to: "/admin", search: (state) => ({ shop: state.shop }) });
                        admin.mutate(undefined, {
                          onSuccess: open,
                          onError: (error) => {
                            if (error instanceof HttpError && error.status === 401) open();
                          },
                        });
                      }}
                    />
                  )}
                  {seller.error && <p role="alert">{seller.error.message}</p>}
                  {admin.error && <p role="alert">{admin.error.message}</p>}
                  <ListItem
                    title="Выйти"
                    icon={<LogOut size={22} />}
                    onClick={() => {
                      logout.reset();
                      setSheet("logout");
                    }}
                  />
                </>
              )}
            </QueryBoundary>
          ) : (
            <>
              <ReferralProfileLink />
              <FavoriteProfileLink />
              <Button
                full
                onClick={() => {
                  startContactLogin();
                  setSheet("telegram");
                }}
              >
                Войти
              </Button>
              <PhoneExit />
              <ListItem
                title="Сообщения"
                icon={<MessageCircle size={22} aria-hidden />}
                onClick={() => void navigate({ to: "/chats" })}
              />
              <ListItem
                title="Избранное"
                icon={<Heart size={22} />}
                onClick={() => void navigate({ to: "/favorites" })}
              />
            </>
          )
        }
      </QueryBoundary>
      <ContactSheet mode={sheet === "logout" ? undefined : sheet} close={close} />
      {sheet === "logout" && (
        <Sheet
          open
          title="Выйти из профиля?"
          onOpenChange={(open) => {
            if (!open && !logout.isPending) close();
          }}
        >
          <div className="space-y-2">
            {logout.isError && <p role="alert">Не удалось выйти. {logout.error.message}</p>}
            <Button full loading={logout.isPending} onClick={() => logout.mutate(undefined, { onSuccess: close })}>
              {logout.isError ? "Повторить" : "Выйти"}
            </Button>
            {logout.isPending && <p role="status">Выходим…</p>}
            <Button full variant="secondary" onClick={close} disabled={logout.isPending}>
              Отмена
            </Button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}
