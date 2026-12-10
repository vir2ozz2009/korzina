import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { useToast } from "../../../app/shell/ToastProvider";
import { useBack } from "../../../app/shell/useBack";
import { telegramLaunch } from "../../../app/telegram/launch";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { StickyFooter } from "../../../ui/StickyFooter";
import { BuyerCashbackSummary, CartCashback } from "../../cashback";
import { CartContinue, usePurchaseSummary } from "../../checkout";
import { ContactSheet, useContact } from "../../contact";
import { CartFavorite } from "../../favorite-product";
import { activeReceiving, CartShipping, useReceiving } from "../../receiving";
import { RegularCart } from "../../regular-orders";
import { useAddPromoItems, useCartRecalculating, useConfirmCart, usePromoCart, usePublicCartPromos } from "../api";
import { useCart } from "../CartProvider";
import { cartSnapshot } from "../snapshot";
import { CartView } from "./CartView";
import { useCheckingNotice } from "./useCheckingNotice";
import { usePromoRefresh } from "./usePromoRefresh";

export function CartScreen() {
  const { query, confirmedCart, change, pendingProducts } = useCart();
  const mutating = useCartRecalculating();
  const { refetch } = query;
  const [saved] = useState(cartSnapshot);
  const [opening, setOpening] = useState(true);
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
  const confirm = useConfirmCart(toast);
  const addPromoItems = useAddPromoItems(toast);
  const cart = confirmedCart ?? saved;
  usePromoRefresh(cart?.promo, refetch, !!cart?.favoriteProduct);
  const checking = opening || query.isFetching || mutating;
  const currency = cart?.currency;
  const available = cart?.lines.filter((line) => line.available) ?? [];
  const summary = usePurchaseSummary(available.length > 0 ? cart?.revision : undefined, query.dataUpdatedAt);
  const total = !summary.isError ? summary.data : undefined;
  const showChecking = useCheckingNotice(checking || summary.isFetching, !!cart);
  const receiving = useReceiving(!!cart?.lines.length);
  const shipping = total?.availability ?? receiving.data?.availability ?? null;
  const method = receiving.data ? activeReceiving(receiving.data) : undefined;
  const promotion = usePromoCart();
  const publicQuery = usePublicCartPromos(
    !opening && !cart?.review && query.data?.promo && available.length ? query.data.revision : undefined,
    !!contact.data?.telegramLinked,
  );
  return (
    <CartView
      personalOffersEnabled={!!contact.data?.telegramLinked}
      {...{ cart, query, change, pendingProducts, checking, showChecking, back, shipping, method, promotion }}
      regular={
        cart && contact.data?.telegramLinked ? (
          <RegularCart
            revision={cart.revision}
            disabled={checking || query.isError || !!cart.review || pendingProducts.size > 0}
          />
        ) : undefined
      }
      total={
        total && {
          deliveryMinor: total.deliveryMinor,
          totalMinor: total.totalMinor,
        }
      }
      retry={() => void refetch()}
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
      confirmed={confirm.isSuccess}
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
          <div className="c34-guest-benefit">
            <Button size="md" variant="soft" onClick={() => setContactMode("telegram")}>
              Войти через Telegram
            </Button>
            <p className="text-small text-muted-foreground">Личные скидки и кэшбэк</p>
          </div>
        ) : bootstrap?.features.cashback && cart ? (
          query.isError ? (
            <p role="alert">
              Не удалось загрузить кэшбэк. <Button onClick={() => void refetch()}>Повторить</Button>
            </p>
          ) : query.data?.cashback && contact.data?.telegramLinked ? (
            <CartCashback
              cart={query.data}
              onUnresolvedChange={setCashbackUnresolved}
              disabled={checking || query.isError || !!cart.review || pendingProducts.size > 0}
            />
          ) : undefined
        ) : undefined
      }
      publicOffers={{
        offers: publicQuery.isError ? [] : (publicQuery.data ?? []),
        failed: publicQuery.isError,
        refresh: () => void publicQuery.refetch(),
      }}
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
            deliveryCondition={
              cart.delivery?.feeMinor === 0
                ? "Бесплатно"
                : cart.delivery?.freeFromMinor
                  ? `Бесплатно от ${formatMinor(cart.delivery.freeFromMinor, currency)}`
                  : undefined
            }
            revision={cart.revision}
            disabled={checking || query.isError || !!cart.review || pendingProducts.size > 0}
            open={addressOpen}
            setOpen={setAddressOpen}
          />
        )
      }
      after={
        <>
          {cart?.review && !checking && !query.isError && (
            <StickyFooter floating>
              <Button
                full
                size="xl"
                className="shadow-float"
                loading={confirm.isPending}
                disabled={pendingProducts.size > 0}
                onClick={() => confirm.mutate({ revision: cart.revision, key: crypto.randomUUID() })}
              >
                Принять изменения
              </Button>
            </StickyFooter>
          )}
          <ContactSheet autoStart mode={contactMode} close={() => setContactMode(undefined)} />
        </>
      }
      footer={
        cart && (
          <CartContinue
            actionLabel="К оформлению"
            revision={cart.revision}
            summary={summary}
            disabled={
              checking ||
              query.isError ||
              pendingProducts.size > 0 ||
              !!cart.cashback?.needsConfirmation ||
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
