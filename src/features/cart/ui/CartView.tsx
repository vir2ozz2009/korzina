import { MessageCircle, X } from "lucide-react";
import { Screen } from "../../../app/shell/Screen";
import type { CartLine } from "../../../shared/contracts/cart";
import { formatMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { IconButton } from "../../../ui/IconButton";
import { CartDeliveryTotals } from "./CartDeliveryTotals";
import { CartGroupDetails, CartGroupPromos } from "./CartGroupPromos";
import { CartNotice } from "./CartNotice";
import { CartProductLine } from "./CartProductLine";
import { CartPromotion } from "./CartPromotion";
import type { CartViewProps } from "./cart-view-types";
import { PreviewCartPromotion } from "./PreviewCartPromotion";
import { useCartDetails } from "./useCartDetails";
export function CartView({
  cart,
  query,
  retry,
  addPromoItems,
  checking,
  showChecking = checking,
  confirmed = false,
  pendingProducts,
  change,
  openLine,
  back,
  onEmpty,
  onMessages,
  shipping,
  method,
  total,
  promotion,
  publicOffers,
  personalOffersEnabled,
  regular,
  before,
  favorite,
  cashback,
  cashbackSummary,
  topup,
  after,
  footer,
}: CartViewProps) {
  const Promotion = personalOffersEnabled === false && !onMessages ? PreviewCartPromotion : CartPromotion;
  const sellerPreview = personalOffersEnabled === false && !onMessages;
  const details = useCartDetails(cart);
  const currency = cart?.currency;
  const available = cart?.lines.filter((line) => line.available) ?? [];
  const unavailable = cart?.lines.filter((line) => !line.available) ?? [];
  const promoBlocked = checking || query.isError || !!pendingProducts?.size;
  function row(line: CartLine, currency: string) {
    return (
      <CartProductLine
        key={line.variantId}
        line={line}
        currency={currency}
        context={{ cart, checking, pendingProducts, change, openLine, query, addPromoItems }}
        details={details}
      />
    );
  }

  return (
    <Screen
      template="checkout"
      contentClassName={`r1-cart${sellerPreview ? "" : " ct-scroll"}`}
      header={
        <div className="c34-header">
          <Header
            title="Корзина"
            background="background"
            headingLevel={1}
            onBack={back}
            telegram={!!window.Telegram?.WebApp}
            actions={
              sellerPreview ? (
                <IconButton aria-label="Закрыть корзину" className="text-muted-foreground" onClick={back}>
                  <X size={22} aria-hidden />
                </IconButton>
              ) : (
                onMessages && (
                  <IconButton aria-label="Сообщения" onClick={onMessages}>
                    <MessageCircle size={22} aria-hidden />
                  </IconButton>
                )
              )
            }
          />
        </div>
      }
      state={{
        query: { ...query, data: cart ?? (query.isError ? [] : undefined), isError: false },
        empty: !!cart && cart.lines.length === 0 && !query.isError,
        emptyTitle: "Корзина пуста",
        emptyDescription: "",
        onEmpty,
      }}
      after={after}
    >
      <CartNotice cart={cart} checking={showChecking} error={query.isError} confirmed={confirmed} retry={retry} />
      {cart && currency && cart.lines.length > 0 && (
        <section className="c34-cart space-y-3">
          {before}
          {cart.lines.some((line) => line.offer) && (
            <ul className="space-y-3">{cart.lines.filter((line) => line.offer).map((line) => row(line, currency))}</ul>
          )}
          {available.some((line) => !line.offer) && (
            <Card className="c34-products ro-cart-context">
              <ul className="ro-preview space-y-3">
                {available.filter((line) => !line.offer).map((line) => row(line, currency))}
              </ul>
            </Card>
          )}
          {topup}
          <Card className="c34-benefits b1-benefits">
            <CartGroupPromos
              cart={cart}
              currency={currency}
              blocked={promoBlocked}
              add={addPromoItems}
              open={(item, trigger) => details.open(item.sourceId, trigger)}
            />
            {cart.promo && (
              <Promotion
                cart={cart}
                listError={query.isError}
                retryList={retry}
                currency={currency}
                disabled={checking || query.isError || !!pendingProducts?.size}
                mutation={promotion}
                publicOffers={publicOffers}
                personalOffersEnabled={personalOffersEnabled}
                deliveryMinor={total?.deliveryMinor ?? undefined}
              />
            )}
            <div className="empty:hidden has-[>.cart-favorite-prompt]:-mx-5 has-[>.cart-favorite-prompt]:bg-background">
              {favorite}
            </div>
            {cashback}
          </Card>
          <Card role="region" aria-label="Итог заказа" className="r1-cart-summary r1-totals b1-totals">
            <div className="c34-money text-meta">
              <span>Товары</span>
              <strong>{formatMinor(cart.itemsMinor ?? cart.totalMinor, currency)}</strong>
            </div>
            {cart.adjustments.map((item) => (
              <div
                key={item.sourceId}
                className={`c34-money text-meta ${item.code && !item.groups ? "b1-promo-saving" : ""}`}
              >
                <span className="min-w-0 wrap-anywhere">
                  {item.groups?.type === "gift"
                    ? "Количество в подарок"
                    : item.code && !item.groups
                      ? "Промокод"
                      : item.label}
                </span>
                <strong className="text-status-success-foreground">{`−${formatMinor(-item.amount, currency)}`}</strong>
              </div>
            ))}
            <CartDeliveryTotals {...{ cart, currency, method, shipping, total, sellerPreview }} />
          </Card>
          {cashbackSummary}
          {regular}
          {unavailable.some((line) => !line.offer) && (
            <Card size="lg">
              <h2 className="text-title-3">Сейчас нет в наличии</h2>
              <ul className="space-y-4">
                {unavailable.filter((line) => !line.offer).map((line) => row(line, currency))}
              </ul>
            </Card>
          )}
        </section>
      )}
      {details.detail && (
        <CartGroupDetails
          adjustment={details.adjustment}
          part={details.adjustment?.allocations?.find(({ variantId }) => variantId === details.detail?.variantId)}
          {...{ cart, currency }}
          close={details.close}
          returnFocus={details.returnFocus}
        />
      )}
      {available.length > 0 && cart && footer}
    </Screen>
  );
}
