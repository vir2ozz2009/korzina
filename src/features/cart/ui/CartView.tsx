import { ChevronRight, MessageCircle, X } from "lucide-react";
import { Screen } from "../../../app/shell/Screen";
import type { CartLine } from "../../../shared/contracts/cart";
import { favoriteLine } from "../../../shared/favorite-line";
import { formatMinor, multiplyMinor } from "../../../shared/money";
import { beforeRegularDiscount } from "../../../shared/regular-orders";
import { Card } from "../../../ui/Card";
import { Header } from "../../../ui/Header";
import { IconButton } from "../../../ui/IconButton";
import { ProductRow } from "../../../ui/ProductRow";
import { BuyerCashbackSummary } from "../../cashback";
import { CartDeliveryTotals } from "./CartDeliveryTotals";
import { CartGiftHints, CartGroupDetails, CartGroupPromos } from "./CartGroupPromos";
import { CartNotice } from "./CartNotice";
import { CartPromotion } from "./CartPromotion";
import type { CartViewProps } from "./cart-view-types";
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
  cashbackEarnVisible,
  after,
  footer,
}: CartViewProps) {
  const sellerPreview = personalOffersEnabled === false && !onMessages;
  const details = useCartDetails(cart);
  const currency = cart?.currency;
  const available = cart?.lines.filter((line) => line.available) ?? [];
  const unavailable = cart?.lines.filter((line) => !line.available) ?? [];
  const issues = new Map(cart?.review?.changes.map((issue) => [issue.variantId, issue]));
  const promoBlocked = checking || !!cart?.review || query.isError || !!pendingProducts?.size;
  function row(line: CartLine, currency: string) {
    const issue = issues.get(line.variantId);
    const pending = pendingProducts?.has(line.productId) ?? false;
    const previous = issue?.oldPriceMinor ?? line.oldPriceMinor;
    const amount = multiplyMinor(line.priceMinor, line.quantity);
    const savings =
      cart?.adjustments
        .filter((item) => item.source !== "regular")
        .flatMap((item) => item.allocations ?? [])
        .filter((part) => part.variantId === line.variantId)
        .reduce((sum, part) => sum + part.amount, 0) ?? 0;
    const gift = line.available
      ? cart?.adjustments.flatMap((item) =>
          (item.allocations ?? [])
            .filter((part) => part.variantId === line.variantId && part.gifts)
            .map((part) => ({ item, count: part.gifts ?? 0 })),
        )
      : undefined;
    const giftCount = gift?.reduce((sum, part) => sum + part.count, 0) ?? 0;
    return (
      <li key={line.variantId}>
        <ProductRow
          variant="cart"
          name={line.name}
          unit={line.unit}
          image={line.image ?? undefined}
          quantity={line.quantity}
          max={line.stock ?? 999}
          currency={currency}
          amountMinor={
            line.available
              ? beforeRegularDiscount(line.totalMinor ?? amount, line.variantId, cart?.adjustments)
              : amount
          }
          oldMinor={previous != null ? multiplyMinor(previous, line.quantity) : savings ? amount : undefined}
          priceReason={
            cart?.favoriteProduct?.activeProductId === line.productId
              ? (cart.adjustments.find(
                  (a) =>
                    a.kind === "promotion" &&
                    a.allocations?.some((part) => part.variantId === line.variantId && part.amount > 0),
                )?.label ?? (line.oldPriceMinor && line.oldPriceMinor > line.priceMinor ? "Цена по акции" : undefined))
              : undefined
          }
          {...favoriteLine(line, cart?.adjustments, currency)}
          note={
            !line.available
              ? "Не учитывается"
              : issue?.remaining === undefined
                ? undefined
                : `Осталось ${issue.remaining}`
          }
          unavailable={!line.available}
          disabled={checking || pending || query.isError || !!cart?.review}
          removeDisabled={checking || pending}
          onChange={(quantity) => change(line, quantity, currency)}
          onRemove={() => change(line, 0, currency, true)}
          onOpen={openLine ? () => openLine(line) : undefined}
        />
        {giftCount > 0 && gift?.[0] && (
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-pill bg-status-success px-3 text-small font-semibold text-status-success-foreground"
            onClick={(event) => details.open(gift[0].item.sourceId, event.currentTarget, line.variantId)}
          >
            {giftCount} в подарок <ChevronRight size={14} aria-hidden />
          </button>
        )}
        <CartGiftHints
          hints={line.available && !pending ? cart?.promo?.groupHints : undefined}
          variantId={line.variantId}
          blocked={promoBlocked}
          add={addPromoItems}
        />
      </li>
    );
  }
  return (
    <Screen
      template="checkout"
      contentClassName="r1-cart"
      header={
        <div className="r1-header r1-cart-header bg-background px-3 pt-3 [&_header]:rounded-xl">
          <Header
            title="Корзина"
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
        <>
          {before}
          <Card size="lg" className="ro-cart-context">
            <h2 tabIndex={-1} data-favorite-return-row className="text-title-2">
              Ваш заказ
            </h2>
            {available.length > 0 && (
              <>
                <ul className="ro-preview grid gap-3 [&>li+li]:border-t [&>li+li]:border-border [&>li+li]:pt-3">
                  {available.map((line) => row(line, currency))}
                </ul>
              </>
            )}
          </Card>
          {regular}
          <Card role="region" aria-label="Итог заказа" className="r1-cart-summary r1-totals">
            <CartGroupPromos
              cart={cart}
              currency={currency}
              blocked={promoBlocked}
              add={addPromoItems}
              open={(item, trigger) => details.open(item.sourceId, trigger)}
            />
            {cart.promo && (
              <CartPromotion
                cart={cart}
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
            <div className="flex items-baseline justify-between gap-2">
              <span>Товары</span>
              <strong>{formatMinor(cart.itemsMinor ?? cart.totalMinor, currency)}</strong>
            </div>
            {cart.adjustments.map((item) => (
              <div key={item.sourceId} className="flex justify-between gap-2">
                <span className="min-w-0 wrap-anywhere">
                  {item.groups?.type === "gift" ? "Количество в подарок" : item.label}
                </span>
                <strong className="text-status-success-foreground">−{formatMinor(-item.amount, currency)}</strong>
              </div>
            ))}
            <CartDeliveryTotals {...{ cart, currency, method, shipping, total, sellerPreview }} />
            {total && cashbackEarnVisible && cart.cashback?.status === "active" && !cart.cashback.spendMinor && (
              <BuyerCashbackSummary cashback={cart.cashback} currency={currency} />
            )}
          </Card>
          {unavailable.length > 0 && (
            <Card size="lg">
              <h2 className="text-title-3">Сейчас нет в наличии</h2>
              <ul className="space-y-4">{unavailable.map((line) => row(line, currency))}</ul>
            </Card>
          )}
        </>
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
      {available.length > 0 && cart && !cart.review && footer}
    </Screen>
  );
}
