import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Heart, MapPin, MessageCircle, Package, Repeat2, Send, Ticket } from "lucide-react";
import type { ReactNode } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { Avatar } from "../../../ui/Avatar";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ListItem } from "../../../ui/ListItem";
import { CashbackProfileLink } from "../../cashback";
import { PhoneExit } from "../../contact";
import { FavoriteProfileLink, usePublicTerms } from "../../favorite-product";
import { ReferralProfileLink } from "../../referrals";
import { useRegular } from "../../regular-orders";
import { useAddresses, type useProfile } from "../api";

type Person = NonNullable<ReturnType<typeof useProfile>["data"]>;
export function ProfileContent({
  person,
  login,
  logout,
  work,
}: {
  person?: Person;
  login: () => void;
  logout: () => void;
  work?: ReactNode;
}) {
  const navigate = useNavigate();
  const guest = !person;
  const telegram = !!person?.telegramLinked;
  const terms = usePublicTerms();
  const regular = useRegular(telegram);
  const addresses = useAddresses(!guest);
  const benefit = (bootstrap?.features.cashback && telegram) || bootstrap?.features.promotions || terms.data?.program;
  const summary = person && "summary" in person ? person.summary : undefined;
  return (
    <div className="page r5-profile" data-r5-profile>
      {guest ? (
        <Card className="r5-card guest-card">
          <h2>Войдите, чтобы видеть заказы и копить кэшбэк</h2>
          <Button full onClick={login}>
            Войти
          </Button>
          <PhoneExit />
        </Card>
      ) : (
        <button
          type="button"
          className="profile-identity r5-card"
          onClick={() => void navigate({ to: "/profile/data" })}
        >
          <span className="avatar">
            <Avatar
              name={person.name || "Покупатель"}
              initials={
                person.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase() || "?"
              }
            />
          </span>
          <span className="identity-copy">
            <strong>{person.name || "Имя не указано"}</strong>
            <small>{telegram ? "Telegram подключён" : person.phone}</small>
          </span>
          <ChevronRight size={18} className="muted" />
        </button>
      )}
      {!guest &&
        !telegram &&
        (regular.isPending || regular.isError || regular.data?.enabled || regular.data?.offer) && (
          <button type="button" className="telegram-banner" onClick={login}>
            <Send size={22} />
            <span>{bootstrap?.features.cashback ? "Подключите Telegram — будет кэшбэк" : "Подключите Telegram"}</span>
            <ChevronRight size={18} />
          </button>
        )}
      <div className="profile-tiles">
        {!guest && (
          <>
            <button
              type="button"
              className="profile-tile"
              onClick={() => void navigate({ to: "/orders", search: buyerOrderSearch })}
              aria-label={`Заказы${summary?.waiting ? ", ждёт ответа" : ""}`}
            >
              <Package size={24} />
              <span>Заказы</span>
              {summary?.waiting && <i className="expectation-dot" />}
            </button>
            <button type="button" className="profile-tile" onClick={() => void navigate({ to: "/chats" })}>
              <MessageCircle size={24} />
              <span>Сообщения</span>
              {!!summary?.unread && <b className="tile-badge">{summary.unread}</b>}
            </button>
          </>
        )}
        <button type="button" className="profile-tile" onClick={() => void navigate({ to: "/favorites" })}>
          <Heart size={24} />
          <span>Избранное</span>
        </button>
      </div>
      {!!benefit && (
        <>
          <h2 className="group-title">Выгода</h2>
          <div className="row-group">
            {telegram && bootstrap?.features.cashback && (
              <div className="r5-kit-row">
                <CashbackProfileLink confirmed />
              </div>
            )}
            {!!summary?.offers && bootstrap?.features.promotions && (
              <div className="r5-kit-row">
                <ListItem
                  size="lg"
                  variant="plain"
                  title="Мои предложения"
                  icon={<Ticket size={22} />}
                  value={summary.offers}
                  onClick={() => void navigate({ to: "/profile/offers" })}
                />
              </div>
            )}
            {terms.data?.program && (
              <div className="r5-kit-row">
                <FavoriteProfileLink />
              </div>
            )}
            {bootstrap?.features.promotions && (
              <div className="r5-kit-row">
                <ReferralProfileLink />
              </div>
            )}
          </div>
        </>
      )}
      {!guest && (
        <div className="row-group profile-secondary">
          {telegram && (regular.isPending || regular.isError || regular.data?.enabled || regular.data?.offer) && (
            <div className="r5-kit-row">
              <ListItem
                size="lg"
                variant="plain"
                title="Регулярный заказ"
                icon={<Repeat2 size={22} />}
                value={regular.data?.enabled ? `каждые ${regular.data.period} дн.` : undefined}
                onClick={() => void navigate({ to: "/profile/regular" })}
              />
            </div>
          )}
          <div className="r5-kit-row">
            <ListItem
              size="lg"
              variant="plain"
              title="Адреса"
              value={addresses.data?.addresses.length || <></>}
              icon={<MapPin size={22} />}
              onClick={() => void navigate({ to: "/profile/addresses" })}
            />
          </div>
        </div>
      )}
      {work}
      {!guest && (
        <button type="button" className="quiet-button logout" onClick={logout}>
          Выйти
        </button>
      )}
    </div>
  );
}
