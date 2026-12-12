import { Ticket } from "lucide-react";
import { useState } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import { formatOfferPeriod } from "../../../shared/datetime";
import { checkResponse } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { shopApi } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { PublicCartPromos } from "./PublicCartPromos";

type Code = NonNullable<NonNullable<Cart["promo"]>["codes"]>["items"][number];
export function CartCodes({
  cart,
  currency,
  disabled,
  selected,
  select,
  apply,
}: {
  cart: Cart;
  currency: string;
  disabled: boolean;
  selected?: string;
  select: (id: string) => void;
  apply: (item: Code) => void;
}) {
  const [more, setMore] = useState<{ revision: number; items: Code[]; nextCursor?: string }>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const page = cart.promo?.codes;
  const extra = more?.revision === cart.revision ? more : undefined;
  const items = [...(page?.items ?? []), ...(extra?.items ?? [])];
  const nextCursor = extra ? extra.nextCursor : page?.nextCursor;
  const current = items.find((item) => item.id === selected);
  async function load() {
    if (loading || !nextCursor) return;
    setLoading(true);
    setFailed(false);
    try {
      const response = await shopApi.api.cart.$get({ query: { codesCursor: nextCursor } });
      await checkResponse(response);
      const result = await response.json();
      if (result.revision !== cart.revision) throw new Error("Корзина изменилась");
      setMore({
        revision: cart.revision,
        items: [...(extra?.items ?? []), ...(result.promo?.codes?.items ?? [])],
        nextCursor: result.promo?.codes?.nextCursor,
      });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  if (current)
    return (
      <PublicCartPromos
        cart={cart}
        offers={[
          {
            ...current.terms,
            id: current.id,
            scopeNames: [current.terms.scope.type === "all" ? "Все товары" : "Выбранные товары"],
            applicable: current.applicableNow,
            missingMinor: current.missingMinor,
          },
        ]}
        currency={currency}
        selected={current.id}
        open={select}
        pending={disabled}
        manual={() => {}}
        apply={() => apply(current)}
      />
    );
  return (
    <div className="b1-codes">
      {!items.length && <p>Пока нет доступных промокодов</p>}
      {items.map((item) => (
        <article key={item.id} className="b1-offer">
          <button
            type="button"
            className="b1-offer-main"
            disabled={disabled || !item.applicableNow}
            onClick={() => apply(item)}
          >
            <Ticket size={22} />
            <span>
              <strong>
                {item.terms.code} ·{" "}
                {item.terms.delivery ? "Бесплатная доставка" : `−${formatMinor(item.savingsMinor ?? 0, currency)}`}
              </strong>
              <small>
                {item.terms.minimumMinor ? `На товары от ${formatMinor(item.terms.minimumMinor, currency)} · ` : ""}
                {formatOfferPeriod(item.terms.fromDate, item.terms.throughDate, "UTC")}
              </small>
              {item.missingMinor > 0 && <small>ещё {formatMinor(item.missingMinor, currency)}</small>}
            </span>
          </button>
          <button type="button" className="b1-link" onClick={() => select(item.id)}>
            Условия
          </button>
        </article>
      ))}
      {failed && <p role="status">Не удалось загрузить промокоды</p>}
      {nextCursor && (
        <Button full variant="secondary" loading={loading} onClick={() => void load()}>
          {failed ? "Повторить" : "Показать ещё"}
        </Button>
      )}
    </div>
  );
}
