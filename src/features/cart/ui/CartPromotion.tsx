import { Ticket, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";
import { Sheet } from "../../../ui/Sheet";
import { CartReferral } from "../../referrals";
import type { PromoCartInput } from "../api";
import { CartCodes } from "./CartCodes";
import { ComparePromoCodes } from "./ComparePromoCodes";
import { PersonalCartOffers } from "./PersonalCartOffers";
import type { PublicOffers } from "./PublicCartPromos";
import { promoMessage } from "./promo-message";
export function CartPromotion({
  cart,
  currency,
  disabled,
  deliveryMinor = 0,
  mutation,
  personalOffersEnabled = true,
}: {
  cart: Cart;
  currency: string;
  disabled: boolean;
  deliveryMinor?: number;
  mutation: { isPending: boolean; mutateAsync: (value: { input: PromoCartInput; key: string }) => Promise<Cart> };
  publicOffers?: PublicOffers;
  personalOffersEnabled?: boolean;
}) {
  const [mode, setMode] = useState<"compare" | "public" | "personal">();
  const [selected, setSelected] = useState<string>();
  const [comparedOffer, setComparedOffer] = useState<string>();
  const [input, setInput] = useState(cart.promo?.reason !== "applied" ? (cart.promo?.code ?? "") : "");
  const [candidate, setCandidate] = useState<NonNullable<Cart["promo"]>["alternative"]>();
  const [error, setError] = useState("");
  const [rejectedCode, setRejectedCode] = useState("");
  const key = useRef<{ value: string; key: string }>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLFormElement>(null);
  const { promo } = cart;
  const count = disabled ? 0 : (promo?.codes?.applicableCount ?? 0);
  const applied = promo?.reason === "applied";
  const savings = cart.adjustments
    .filter((item) => item.code === promo?.code)
    .reduce((sum, item) => sum - item.amount, 0);
  const deliverySavings = cart.delivery?.benefit?.code === promo?.code ? cart.delivery?.benefit : undefined;
  const alternative = candidate ?? promo?.alternative;
  const canSubmit = !!input.trim() && input.trim().toUpperCase() !== rejectedCode && !mutation.isPending;
  const close = () => {
    setMode(undefined);
    setSelected(undefined);
    setComparedOffer(undefined);
    setCandidate(undefined);
    setError("");
    setRejectedCode("");
  };
  function openOffers(id?: string) {
    setSelected(id);
    setError("");
    setMode("public");
  }
  const submit = async (
    action: "remove" | "keep" | "compare" | "apply",
    code = input,
    comparedTotal?: number,
    publicOfferId?: string,
    comparedDeliveryMinor?: number | null,
  ) => {
    if (mutation.isPending) return;
    setError("");
    const expectedRevision = cart.revision;
    const request =
      action === "remove" || action === "keep"
        ? ({ promoAction: action, expectedRevision } as const)
        : { promoAction: action, code, expectedRevision, comparedTotal, comparedDeliveryMinor, publicOfferId };
    const value = JSON.stringify(request);
    if (key.current?.value !== value) key.current = { value, key: crypto.randomUUID() };
    try {
      const result = await mutation.mutateAsync({ input: request, key: key.current.key });
      key.current = undefined;
      if (action === "compare") {
        const compared = result.promo?.alternative;
        if (!compared || compared.reason === "unknown") {
          setRejectedCode(code.trim().toUpperCase());
          setError(promoMessage({ reason: "unknown" }, currency) ?? "");
          field.current?.querySelector("input")?.focus();
          return;
        }
        setCandidate(compared);
        setComparedOffer(publicOfferId);
        setMode("compare");
      } else {
        setInput(result.promo?.reason === "applied" || action === "remove" ? "" : code);
        close();
      }
    } catch (failure) {
      const details = failure instanceof HttpError ? failure.details : null;
      const promo =
        details && typeof details === "object" && "promo" in details ? (details.promo as Cart["promo"]) : undefined;
      if (promo?.reason) {
        setRejectedCode(code.trim().toUpperCase());
        setCandidate(undefined);
        setMode(undefined);
        setInput(code);
      }
      setError(
        promoMessage(promo, currency) ??
          (failure instanceof TypeError ? "Нет связи. Повторите." : (failure as Error).message),
      );
      field.current?.querySelector("input")?.focus();
    }
  };
  return (
    <>
      <CartReferral
        cart={cart}
        currency={currency}
        enabled={personalOffersEnabled}
        choose={() => setMode("personal")}
      />
      <section className="b1-promo" aria-label="Промокод">
        {applied ? (
          <div className="b1-applied" role="status">
            <Ticket size={20} />
            <strong>
              {promo.code} ·{" "}
              {deliverySavings?.baseMinor === null
                ? "Бесплатная доставка"
                : `−${formatMinor(deliverySavings?.amountMinor ?? savings, currency)}`}
            </strong>
            <IconButton
              ref={trigger}
              aria-label="Снять промокод"
              disabled={disabled || mutation.isPending}
              onClick={() => void submit("remove")}
            >
              <X size={19} />
            </IconButton>
          </div>
        ) : (
          <form
            ref={field}
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit && !disabled)
                void submit(promo?.code && promo.code !== input.trim().toUpperCase() ? "compare" : "apply");
            }}
          >
            <div className="b1-promo-row">
              <div className="b1-promo-field">
                <Input
                  label="Промокод"
                  placeholder="Промокод"
                  autoComplete="off"
                  maxLength={40}
                  value={input}
                  disabled={disabled || mutation.isPending}
                  className={count > 0 ? "b1-code-with-ticket" : ""}
                  onChange={(event) => {
                    setInput(event.target.value);
                    setError("");
                  }}
                />
                {count > 0 && (
                  <button
                    type="button"
                    ref={trigger}
                    className="b1-ticket"
                    aria-label={`Ваши промокоды: ${count} подходят сейчас`}
                    onClick={() => openOffers()}
                  >
                    <Ticket size={26} />
                    <span>{count}</span>
                  </button>
                )}
              </div>
              <Button type="submit" variant="soft" disabled={!canSubmit || disabled} loading={mutation.isPending}>
                Применить
              </Button>
            </div>
            {error && (
              <p className="b1-error" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </section>
      {promo?.alternative && <p className="text-caption">Выберите код для объединённой корзины</p>}
      {promo?.personalSelectionUnavailable && (
        <p role="status">Выбранная скидка недоступна. Выбрана наиболее выгодная.</p>
      )}
      {promoMessage(promo, currency) && (
        <p className="text-caption text-muted-foreground">{promoMessage(promo, currency)}</p>
      )}
      <Sheet
        open={!!mode}
        unmountOnClose
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) close();
        }}
        returnFocus={trigger}
        title={mode === "personal" ? "Личная скидка" : mode === "compare" ? "Сравнить промокоды" : "Ваши промокоды"}
        onBack={mode === "public" && selected ? () => openOffers() : undefined}
        form
      >
        <div className="space-y-3">
          {mode === "public" && (
            <CartCodes
              cart={cart}
              currency={currency}
              disabled={disabled || mutation.isPending}
              selected={selected}
              select={setSelected}
              apply={(item) =>
                void submit(
                  promo?.code && promo.code !== item.terms.code ? "compare" : "apply",
                  item.terms.code,
                  undefined,
                  undefined,
                )
              }
            />
          )}
          {mode === "personal" && <PersonalCartOffers cart={cart} currency={currency} />}
          {mode === "compare" && alternative && (
            <ComparePromoCodes
              code={promo?.code}
              totalMinor={cart.totalMinor}
              {...{ alternative, deliveryMinor, currency }}
              note={promoMessage(alternative, currency)}
              pending={mutation.isPending}
              replace={() =>
                void submit("apply", alternative.code, alternative.totalMinor, comparedOffer, alternative.deliveryMinor)
              }
              keep={() => {
                if (promo?.alternative) void submit("keep");
                else close();
              }}
            />
          )}
          {error && mode && <p role="alert">{error}</p>}
        </div>
      </Sheet>
    </>
  );
}
