import { Ticket } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { Cart } from "../../../shared/contracts/cart";
import { formatOfferPeriod } from "../../../shared/datetime";
import { checkResponse } from "../../../shared/http-error";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { shopApi, shopTimeZone } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { PublicCartPromos } from "./PublicCartPromos";

type Code = NonNullable<NonNullable<Cart["promo"]>["codes"]>["items"][number];
export function CartCodes({
  cart,
  listError,
  retryList,
  currency,
  disabled,
  selected,
  select,
  apply,
}: {
  cart: Cart;
  listError?: boolean;
  retryList?: () => void;
  currency: string;
  disabled: boolean;
  selected?: string;
  select: (id: string) => void;
  apply: (item: Code) => void;
}) {
  const epoch = buyerSessionEpoch();
  const request = useRef<AbortController>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new cart or buyer invalidates pending pages, even when the revision is unchanged.
  useEffect(() => {
    setLoading(false);
    return () => {
      request.current?.abort();
    };
  }, [cart, epoch]);
  const [more, setMore] = useState<{ cart: Cart; epoch: number; items: Code[]; nextCursor?: string }>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const page = cart.promo?.codes;
  const extra = more?.cart === cart && more.epoch === epoch ? more : undefined;
  const items = [...(page?.items ?? []), ...(extra?.items ?? [])];
  const nextCursor = extra ? extra.nextCursor : page?.nextCursor;
  const current = items.find((item) => item.id === selected);
  async function load() {
    if (loading || !nextCursor) return;
    setLoading(true);
    setFailed(false);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await shopApi.api.cart.$get(
        { query: { codesCursor: nextCursor } },
        { init: { signal: controller.signal } },
      );
      await checkResponse(response);
      const result = await response.json();
      if (controller.signal.aborted || epoch !== buyerSessionEpoch()) return;
      if (result.revision !== cart.revision) throw new Error("Корзина изменилась");
      setMore({
        cart,
        epoch,
        items: [...(extra?.items ?? []), ...(result.promo?.codes?.items ?? [])],
        nextCursor: result.promo?.codes?.nextCursor,
      });
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  if (listError)
    return (
      <>
        <p role="status">Не удалось загрузить промокоды</p>
        <Button full variant="secondary" onClick={retryList}>
          Повторить
        </Button>
      </>
    );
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
                {item.terms.delivery
                  ? "Бесплатная доставка"
                  : item.terms.discount.type === "percent"
                    ? `Скидка ${fromBasisPoints(item.terms.discount.value)}%`
                    : `−${formatMinor(item.savingsMinor ?? 0, currency)}`}
              </strong>
              <small>
                {item.terms.minimumMinor ? `На товары от ${formatMinor(item.terms.minimumMinor, currency)} · ` : ""}
                {formatOfferPeriod(item.terms.fromDate, item.terms.throughDate, shopTimeZone)}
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
