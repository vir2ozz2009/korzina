import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { useToast } from "../../../app/shell/ToastProvider";
import { useBack } from "../../../app/shell/useBack";
import { telegramLaunch } from "../../../app/telegram/launch";
import { Button } from "../../../ui/Button";
import { BuyerCashbackSummary, CartCashback } from "../../cashback";
import { CartContinue, usePurchaseSummary } from "../../checkout";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import { CartFavorite } from "../../favorite-product";
import { activeReceiving, CartShipping, useReceiving } from "../../receiving";
import { RegularCart } from "../../regular-orders";
import { useAddPromoItems, useCartRecalculating, usePromoCart } from "../api";
import { useCart } from "../CartProvider";
import { cartSnapshot } from "../snapshot";
import { useTopupBuyer } from "../topup-api";
import { CartSignIn } from "./CartSignIn";
import { CartView } from "./CartView";
import { useCheckingNotice } from "./useCheckingNotice";
import { usePromoRefresh } from "./usePromoRefresh";

const CartTopup = lazy(() => import("./CartTopup").then(({ CartTopup }) => ({ default: CartTopup })));

export function CartScreen() {
  const { query, confirmedCart, change, changeTopup, pendingProducts } = useCart();
  const buyerEpoch = useTopupBuyer();
  const mutating = useCartRecalculating();
  const { refetch } = query;
  const [saved] = useState(() => ({ epoch: buyerEpoch, cart: cartSnapshot() }));
  const [opening, setOpening] = useState(true);
  const [openedTopup, setOpenedTopup] = useState(false);
  const [cashbackUnresolved, setCashbackUnresolved] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [contactMode, setContactMode] = useState<"telegram" | "phone">();
  const contact = useContact(!!query.data?.lines.length);
  useEffect(() => {
    let open = true;
    void refetch({ cancelRefetch: false }).finally(() => {
      if (open) setOpening(false);
    });
    return () => {
      open = false;
    };
  }, [refetch]);

  const navigate = useNavigate();
  const back = useBack();
  const toast = useToast();
  const addPromoItems = useAddPromoItems(toast);
  const cart = confirmedCart ?? (saved.epoch === buyerEpoch ? saved.cart : undefined);
  usePromoRefresh(cart?.promo, refetch);
  const refresh = useCallback(() => {
    void refetch({ cancelRefetch: false });
  }, [refetch]);
  const checking = opening || query.isFetching || mutating;
  const currency = cart?.currency;
  const available = cart?.lines.filter((line) => line.available) ?? [];
  const receiving = useReceiving(!!cart?.lines.length);
  const summary = usePurchaseSummary(
    available.length > 0 ? cart?.revision : undefined,
    query.dataUpdatedAt,
    buyerEpoch,
  );
  const total = !summary.isError ? summary.data : undefined;
  const confirmedTotal = summary.isPlaceholderData ? undefined : total;
  const showChecking = useCheckingNotice(checking || summary.isFetching, !!cart);
  const shipping = total?.availability ?? receiving.data?.availability ?? null;
  const method = receiving.data ? activeReceiving(receiving.data) : undefined;
  const promotion = usePromoCart();
  const topupChecking =
    checking ||
    receiving.isFetching ||
    summary.isFetching ||
    summary.isPending ||
    summary.isPlaceholderData ||
    addressOpen;
  const hint =
    confirmedTotal &&
    !confirmedTotal.shortMinor &&
    confirmedTotal.acceptingOrders &&
    !(confirmedTotal.method && confirmedTotal.unavailable?.[confirmedTotal.method])
      ? confirmedTotal.hint
      : undefined;
  useEffect(() => {
    if (hint || confirmedTotal?.topup) setOpenedTopup(true);
  }, [hint, confirmedTotal?.topup]);
  return (
    <CartView
      personalOffersEnabled={!!contact.data?.telegramLinked}
      {...{ cart, query, change, pendingProducts, checking, showChecking, back, shipping, method, promotion }}
      regular={
        cart && contact.data?.telegramLinked ? (
          <RegularCart revision={cart.revision} disabled={checking || query.isError || pendingProducts.size > 0} />
        ) : undefined
      }
      total={
        total && {
          deliveryMinor: total.deliveryMinor,
          totalMinor: total.totalMinor,
        }
      }
      retry={refresh}
      topup={
        cart &&
        currency &&
        !query.isError &&
        (confirmedTotal?.topup || hint || openedTopup) && (
          <Suspense fallback={null}>
            <CartTopup
              key={buyerEpoch}
              {...{ cart, currency, hint, refresh }}
              epoch={buyerEpoch}
              goal={confirmedTotal?.topup}
              checking={topupChecking}
              version={[cart.revision, query.dataUpdatedAt, receiving.dataUpdatedAt, summary.dataUpdatedAt]}
              change={(line, quantity, goal) => changeTopup(line, quantity, currency, goal, cart.revision)}
            />
          </Suspense>
        )
      }
      addPromoItems={(items) => {
        if (cart && !addPromoItems.isPending)
          addPromoItems.mutate({
            input: {
              addItems: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
              expectedRevision: cart.revision,
            },
            key: crypto.randomUUID(),
          });
      }}
      confirmed={false}
      favorite={
        cart &&
        contact.data?.telegramLinked && (
          <CartFavorite
            assigned={!!(cart.favoriteProduct?.currentProductId || cart.favoriteProduct?.futureProductId)}
          />
        )
      }
      cashbackSummary={
        total &&
        currency &&
        bootstrap?.features.cashback &&
        contact.data?.telegramLinked &&
        !query.isError &&
        cart?.cashback?.status === "active" &&
        !cart.cashback.spendMinor ? (
          <BuyerCashbackSummary cashback={cart.cashback} currency={currency} />
        ) : undefined
      }
      cashback={
        contact.data && !contact.data.telegramLinked ? (
          <CartSignIn
            onTelegram={() => {
              startContactLogin();
              setContactMode("telegram");
            }}
          />
        ) : (bootstrap?.features.cashback || cart?.cashbackUnavailable) && cart ? (
          query.isError ? (
            <p role="alert">
              Не удалось загрузить кэшбэк. <Button onClick={() => void refetch()}>Повторить</Button>
            </p>
          ) : (query.data?.cashback || query.data?.cashbackUnavailable) && contact.data?.telegramLinked ? (
            <CartCashback
              cart={query.data}
              onUnresolvedChange={setCashbackUnresolved}
              disabled={checking || query.isError || pendingProducts.size > 0}
            />
          ) : undefined
        ) : undefined
      }
      openLine={(line) =>
        void navigate({ to: "/p/$id", params: { id: line.productId }, search: { variant: line.variantId } })
      }
      onEmpty={() => void navigate({ to: "/" })}
      onMessages={() => void navigate({ to: "/chats" })}
      before={
        cart &&
        currency && (
          <CartShipping
            currency={currency}
            deliveryCondition={cart.delivery?.feeMinor === 0 ? "Бесплатно" : undefined}
            revision={cart.revision}
            disabled={checking || query.isError || pendingProducts.size > 0}
            open={addressOpen}
            setOpen={setAddressOpen}
          />
        )
      }
      after={<ContactSheet autoStart mode={contactMode} close={() => setContactMode(undefined)} />}
      footer={
        cart && (
          <CartContinue
            actionLabel="К оформлению"
            revision={cart.revision}
            summary={summary}
            receivingUnavailable={!!receiving.data && (!receiving.data.acceptingOrders || !method)}
            disabled={
              topupChecking ||
              receiving.isPending ||
              query.isError ||
              pendingProducts.size > 0 ||
              !!cart.cashbackUnavailable ||
              cashbackUnresolved
            }
            address={() => setAddressOpen(true)}
            contact={() => setContactMode(telegramLaunch ? "phone" : "telegram")}
          />
        )
      }
    />
  );
}
