import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, Heart, Package, Percent, Repeat2, Star, Wallet } from "lucide-react";
import { bootstrap } from "../../../app/bootstrap";
import { cabinetStorefront } from "../../../app/cabinet-storefront";
import { telegramLaunch } from "../../../app/telegram/launch";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { buyerOrderSearch } from "../../../shared/shop-api";
import { hasBuyerMarker } from "../../../shared/shop-session";
import { Button } from "../../../ui/Button";
import { QuickChip } from "../../../ui/QuickChip";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { useHomeRail } from "../../../ui/useHomeRail";
import { useCashbackBalance } from "../../cashback";
import { useContact } from "../../contact";
import { usePublicTerms } from "../../favorite-product";
import { useFavorites } from "../../favorites";
import { useActiveOrders } from "../../orders";
import { useRegular } from "../../regular-orders";

import { useOfferSignals } from "../storefront-offers-api";
export function QuickHome() {
  const enabled = !cabinetStorefront;
  const buyer = enabled && !!(hasBuyerMarker() || telegramLaunch);
  const contact = useContact(buyer);
  const linked = buyer && !!contact.data?.telegramLinked && errorKind(contact.error) !== "access";
  const orders = useActiveOrders(buyer);
  const balance = useCashbackBalance(linked);
  const terms = usePublicTerms(enabled);
  const regular = useRegular(linked);
  const favorites = useFavorites();
  const signals = useOfferSignals(enabled);
  const freshSignals =
    signals.isError || (signals.data?.validUntil != null && Date.now() >= signals.data.validUntil)
      ? undefined
      : signals.data;
  const pendingSignals = signals.isPending || (signals.isFetching && !freshSignals);
  const newQuick = !!(freshSignals && (freshSignals.sale || freshSignals.bundles));
  const navigate = useNavigate();
  const allowed = (q: { error: unknown }) => errorKind(q.error) !== "access";
  const last = buyer && allowed(orders) ? orders.data?.data.lastCompletedNumber : undefined;
  const cash = linked && bootstrap?.features.cashback && allowed(balance) ? balance.data?.pages[0] : undefined;
  const recurring = linked && allowed(regular) ? regular.data : undefined;
  const choices = [
    last && {
      id: "repeat",
      label: "Повторить заказ",
      icon: <Repeat2 size={18} />,
      open: () =>
        void navigate({
          to: "/orders/$number",
          params: { number: String(last) },
          search: (p) => ({ ...buyerOrderSearch(p), repeat: "1" }),
        }),
    },
    cash?.program?.status === "active" &&
      !!cash.program.published &&
      cash.account.availableMinor > 0 && {
        id: "cashback",
        label: (
          <>
            Кэшбэк{" "}
            <span className="q145-chip-amount">{formatMinor(cash.account.availableMinor, cash.account.currency)}</span>
          </>
        ),
        icon: <Wallet size={18} />,
        open: () => void navigate({ to: "/profile/cashback" }),
      },
    bootstrap?.features.favoriteProduct &&
      terms.data?.program &&
      allowed(terms) && {
        id: "favorite",
        label: "Любимый товар",
        icon: <Star size={18} />,
        open: () => void navigate({ to: "/profile/favorite-product" }),
      },
    !!favorites?.ids.length && {
      id: "favorites",
      label: "Избранное",
      icon: <Heart size={18} />,
      open: () => void navigate({ to: "/favorites" }),
    },
    freshSignals?.sale && {
      id: "sale",
      label: "Скидки",
      icon: <Percent size={18} />,
      open: () => void navigate({ to: "/sales" }),
    },
    freshSignals?.bundles && {
      id: "bundles",
      label: "Наборы",
      icon: <Package size={18} />,
      open: () => void navigate({ to: "/bundles" }),
    },
    recurring?.program.active &&
      recurring.telegram &&
      recurring.enabled && {
        id: "regular",
        label: "Регулярный заказ",
        icon: <CalendarDays size={18} />,
        open: () => void navigate({ to: "/profile/regular", hash: "regular-order" }),
      },
  ].filter((choice) => !!choice);
  const queries = [
    enabled && signals,
    buyer && contact,
    buyer && orders,
    linked && bootstrap?.features.cashback && balance,
    enabled && bootstrap?.features.favoriteProduct && terms,
    linked && regular,
  ].filter((q) => !!q);
  const failed = queries.filter((q) => q.isError && allowed(q));
  const { beforeOpen, ...rail } = useHomeRail(
    `quick:${buyerSessionEpoch()}`,
    choices.map((c) => c.id),
  );
  if (!enabled || (choices.length < 2 && !newQuick && !pendingSignals && !failed.length && !favorites?.failed))
    return null;
  return (
    <section className="q145-quick" aria-label="Быстрые разделы">
      {pendingSignals && (
        <div aria-busy="true">
          <SkeletonBlock className="h-11 w-24 rounded-pill" />
        </div>
      )}
      {(choices.length >= 2 || newQuick) && (
        <div {...rail} className="q145-rail">
          {choices.map((c) => (
            <QuickChip
              key={c.id}
              id={c.id}
              icon={c.icon}
              onClick={() => {
                beforeOpen(c.id);
                c.open();
              }}
            >
              {c.label}
            </QuickChip>
          ))}
        </div>
      )}
      {(!!failed.length || favorites?.failed) && (
        <div role="alert" className="q145-error">
          <span>Не удалось обновить</span>
          <Button
            variant="ghost"
            onClick={() => {
              for (const q of failed) void q.refetch();
              if (favorites?.failed) favorites.retry();
            }}
          >
            Повторить
          </Button>
        </div>
      )}
    </section>
  );
}
