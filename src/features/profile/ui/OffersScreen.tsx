import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatOfferPeriod } from "../../../shared/datetime";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { Sheet } from "../../../ui/Sheet";
import { promoMessage, useCart } from "../../cart";
import { usePersonalOffers, useProfilePublicOffers } from "../api";
import { UseOfferCode } from "./UseOfferCode";

export function OffersScreen() {
  const selected = useSearch({ from: "/profile/offers" }).offer;
  const offers = usePersonalOffers(true, selected);
  const publicOffers = useProfilePublicOffers();
  const [publicLimit, setPublicLimit] = useState(10);
  const [details, setDetails] = useState<string>();
  const { query } = useCart();
  const currency = query.data?.currency;
  const navigate = useNavigate();
  const items = offers.data?.pages.flatMap((page) => page.items) ?? [];
  const publicItems = publicOffers.data?.pages.flatMap((page) => page.items) ?? [];
  const visiblePublic =
    selected || offers.hasNextPage ? [] : publicItems.slice(0, Math.max(0, publicLimit - items.length));
  const activeDetails = publicItems.find((offer) => offer.id === details);
  const morePublic =
    !selected && !offers.hasNextPage && (publicItems.length > visiblePublic.length || publicOffers.hasNextPage);
  return (
    <Screen
      template="list"
      header={<Header title="Ваши доступные предложения" />}
      state={{ query: offers }}
      contentClassName="r1-offers"
    >
      {items.map((offer) => (
        <Card key={offer.id} className={offer.source === "referral" ? "ref-personal-offer" : undefined}>
          <p className="text-small text-primary-text">{offer.source === "referral" ? "За приглашение" : "Для вас"}</p>
          <h3 className="text-title-2">
            {offer.goal === "next" ? "Один раз" : "На каждый заказ"} ·{" "}
            {offer.discount.type === "percent"
              ? `${fromBasisPoints(offer.discount.value)}%`
              : currency
                ? formatMinor(offer.discount.value, currency)
                : offer.discount.value}
          </h3>
          <p>{offer.scope.type === "all" ? "На товары без скидки" : "На выбранные товары без скидки"}</p>
          {offer.minimumMinor > 0 && currency && <p>От суммы {formatMinor(offer.minimumMinor, currency)}</p>}
          <p>{offer.expiresAt ? formatOfferPeriod(undefined, offer.expiresAt, shopTimeZone) : "Без срока"}</p>
          {offer.reason && currency && (
            <p className="text-small text-muted-foreground">
              {!query.data?.lines.length
                ? "Добавьте товары"
                : (promoMessage({ reason: offer.reason, missingMinor: offer.missingMinor }, currency) ??
                  "Условия пока не выполнены")}
            </p>
          )}
          {offer.kind === "automatic" && <p>Применится автоматически</p>}
          {offer.kind === "code" && offer.code && (
            <>
              <p>Промокод: {offer.code}</p>
              <UseOfferCode code={offer.code} />
            </>
          )}
        </Card>
      ))}
      {visiblePublic.map((offer) => (
        <Card key={offer.id}>
          <p className="text-small text-primary-text">Акция магазина</p>
          <h3 className="text-title-2">{offer.name}</h3>
          <p>
            {offer.group?.type === "bundle"
              ? `Цена набора ${currency ? formatMinor(offer.group.priceMinor, currency) : ""}`
              : offer.group?.type === "gift"
                ? `${offer.group.buy + offer.group.gift} по цене ${offer.group.buy}`
                : offer.discount.type === "percent"
                  ? `Скидка ${fromBasisPoints(offer.discount.value)}%`
                  : currency
                    ? `Скидка ${formatMinor(offer.discount.value, currency)}`
                    : "Скидка"}
          </p>
          <p>{offer.scopeNames.join(", ") || "Выбранные товары"}</p>
          {offer.minimumMinor && currency ? <p>От суммы {formatMinor(offer.minimumMinor, currency)}</p> : null}
          <p className="text-meta">{formatOfferPeriod(offer.fromDate, offer.throughDate, shopTimeZone)}</p>
          <Button variant="secondary" onClick={() => setDetails(offer.id)}>
            Условия акции
          </Button>
          {!offer.applicable && <p>Не применяется к текущей корзине</p>}
          {offer.kind === "automatic" ? (
            <p>Применится автоматически</p>
          ) : (
            offer.code && <UseOfferCode code={offer.code} publicOfferId={offer.id} />
          )}
        </Card>
      ))}
      {activeDetails && (
        <Sheet
          open
          title="Условия акции"
          onOpenChange={(open) => {
            if (!open) setDetails(undefined);
          }}
        >
          <div className="space-y-3">
            <h2 className="text-title-3">{activeDetails.name}</h2>
            <p>{activeDetails.scopeNames.join(", ") || "Выбранные товары"}</p>
            <p>{formatOfferPeriod(activeDetails.fromDate, activeDetails.throughDate, shopTimeZone)}</p>
            {!!activeDetails.minimumMinor && currency && (
              <p>От суммы {formatMinor(activeDetails.minimumMinor, currency)}</p>
            )}
          </div>
        </Sheet>
      )}
      {publicOffers.isError && (
        <p role="alert">
          Не удалось загрузить акции магазина.{" "}
          <Button variant="secondary" onClick={() => void publicOffers.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {offers.isSuccess && publicOffers.isSuccess && items.length === 0 && !publicItems.length && (
        <EmptyState title="Нет доступных предложений" action="В магазин" onAction={() => void navigate({ to: "/" })} />
      )}
      {(offers.hasNextPage || morePublic) && (
        <Button
          full
          variant="secondary"
          loading={offers.isFetchingNextPage || publicOffers.isFetchingNextPage}
          onClick={() => {
            if (offers.hasNextPage) void offers.fetchNextPage();
            else {
              const nextLimit = Math.max(publicLimit + 10, items.length + 10);
              setPublicLimit(nextLimit);
              if (publicItems.length < nextLimit - items.length && publicOffers.hasNextPage)
                void publicOffers.fetchNextPage();
            }
          }}
        >
          Показать ещё
        </Button>
      )}
    </Screen>
  );
}
