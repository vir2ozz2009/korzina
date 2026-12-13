import { useNavigate, useSearch } from "@tanstack/react-router";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { useCart } from "../../cart";
import { usePersonalOffers } from "../api";
import { UseOfferCode } from "./UseOfferCode";

export function OffersScreen() {
  const selected = useSearch({ from: "/profile/offers" }).offer;
  const offers = usePersonalOffers(true, selected);
  const { query } = useCart();
  const currency = query.data?.currency;
  const navigate = useNavigate();
  const items = offers.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Screen template="list" className="r5-region" header={<Header title="Мои предложения" />} state={{ query: offers }}>
      <div className="page r5-profile-inner">
        {items.map((offer) => (
          <Card key={offer.id} className="r5-card">
            <h2>{offer.name || "Для вас"}</h2>
            <strong className="benefit">
              {offer.delivery && offer.discount.type === "percent" && offer.discount.value === 10000
                ? "Доставка бесплатно"
                : offer.discount.type === "percent"
                  ? `−${fromBasisPoints(offer.discount.value)}%`
                  : currency
                    ? `−${formatMinor(offer.discount.value, currency)}`
                    : "Скидка"}
              {offer.delivery
                ? offer.discount.type === "percent" && offer.discount.value === 10000
                  ? ""
                  : " на доставку"
                : offer.scope.type === "all"
                  ? " на продукты"
                  : " на выбранные товары"}
            </strong>
            <p className="muted">
              {offer.minimumMinor && currency
                ? `На ${offer.goal === "next" ? "следующий " : ""}заказ от ${formatMinor(offer.minimumMinor, currency)}`
                : offer.goal === "next"
                  ? "На следующий заказ"
                  : "На каждый заказ"}
            </p>
            {offer.kind === "automatic" ? (
              <p>Применится автоматически</p>
            ) : (
              offer.code && (
                <>
                  <p>Промокод: {offer.code}</p>
                  <UseOfferCode code={offer.code} />
                </>
              )
            )}
          </Card>
        ))}
        {!items.length && (
          <Card className="r5-card data-state">
            <h2>Нет доступных предложений</h2>
            <Button onClick={() => void navigate({ to: "/" })}>В магазин</Button>
          </Card>
        )}
        {offers.hasNextPage && (
          <Button
            full
            variant="secondary"
            loading={offers.isFetchingNextPage}
            onClick={() => void offers.fetchNextPage()}
          >
            {offers.isFetchNextPageError ? "Повторить" : "Показать ещё"}
          </Button>
        )}
      </div>
    </Screen>
  );
}
