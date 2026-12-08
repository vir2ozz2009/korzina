import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, CirclePlus, Heart, RotateCcw, Star } from "lucide-react";
import type { ReactNode } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { telegramLaunch } from "../../../app/telegram/launch";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { hasBuyerMarker } from "../../../shared/shop-session";
import { interactive } from "../../../ui/interactive";
import { useCashbackBalance } from "../../cashback";
import { useContact } from "../../contact";
import { usePublicTerms } from "../../favorite-product";
import { useFavorites } from "../../favorites";
import { useActiveOrders } from "../../orders";
import { useRegular } from "../../regular-orders";
import { type QuickKey, quickKeys } from "./quick-keys";

const icon = { size: 20, "aria-hidden": true, className: "shrink-0 text-primary-text" } as const;

export function QuickButtons() {
  const known = hasBuyerMarker() || !!telegramLaunch;
  const contact = useContact(known);
  const person = contact.isError ? undefined : contact.data;
  const telegram = !!person?.telegramLinked;
  const orders = useActiveOrders(known || !!person?.phone || telegram);
  const cashback = useCashbackBalance(telegram);
  const terms = usePublicTerms();
  const favorites = useFavorites();
  const regular = useRegular(telegram);
  const navigate = useNavigate();

  const denied = orders.isError && errorKind(orders.error) === "access";
  const last = denied ? undefined : orders.data?.data.lastCompleted;
  const balance = telegram && bootstrap?.features.cashback ? cashback.data?.pages[0] : undefined;
  const state = telegram ? regular.data : undefined;
  const keys = quickKeys({
    lastCompleted: !!last,
    cashback: balance && { status: balance.program.status, availableMinor: balance.account.availableMinor },
    favoriteProductPublished: !!terms.data?.program,
    favorites: favorites?.ids.length ?? 0,
    regular: state && { enabled: state.enabled, active: state.program.active },
  });
  if (!keys.length) return null;

  const buttons: Record<QuickKey, { label: ReactNode; icon: ReactNode; open: () => void }> = {
    repeat: {
      label: "Повторить заказ",
      icon: <RotateCcw {...icon} />,
      // The order screen opens its existing repeat sheet for ?repeat=1.
      open: () =>
        last &&
        void navigate({
          to: "/orders/$number",
          params: { number: String(last.number) },
          search: (previous) => ({ ...buyerOrderSearch(previous), repeat: "1" as const }),
        }),
    },
    cashback: {
      label: (
        <>
          Кэшбэк
          {balance && (
            <span className="text-meta font-semibold text-primary-text">
              {formatMinor(balance.account.availableMinor, balance.account.currency)}
            </span>
          )}
        </>
      ),
      icon: <CirclePlus {...icon} />,
      open: () => void navigate({ to: "/profile/cashback" }),
    },
    favoriteProduct: {
      label: "Любимый товар",
      icon: <Star {...icon} fill="currentColor" />,
      open: () => void navigate({ to: "/profile/favorite-product" }),
    },
    favorites: { label: "Избранное", icon: <Heart {...icon} />, open: () => void navigate({ to: "/favorites" }) },
    regular: {
      label: "Регулярный заказ",
      icon: <CalendarDays {...icon} />,
      open: () => void navigate({ to: "/profile", hash: "regular" }),
    },
  };
  return (
    <nav
      aria-label="Быстрые разделы"
      data-scroll-restoration-id="home-quick"
      className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          data-quick={key}
          onClick={buttons[key].open}
          className={`${interactive} flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-pill bg-card px-3.5 text-label`}
        >
          {buttons[key].icon}
          {buttons[key].label}
        </button>
      ))}
    </nav>
  );
}
