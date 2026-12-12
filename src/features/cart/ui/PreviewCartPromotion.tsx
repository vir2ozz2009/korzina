import { Ticket } from "lucide-react";
import { useRef, useState } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Divider } from "../../../ui/Divider";
import { Input } from "../../../ui/Input";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { CartReferral } from "../../referrals";
import { type PromoCartInput, usePersonalCartOffers } from "../api";
import { ComparePromoCodes } from "./ComparePromoCodes";
import { PersonalCartOffers } from "./PersonalCartOffers";
import { PublicCartPromos, type PublicOffers, PublicPromoTriggers } from "./PublicCartPromos";
import { promoMessage, promoSheetTitle } from "./promo-message";
export function PreviewCartPromotion({
  cart,
  currency,
  disabled,
  deliveryMinor = 0,
  mutation,
  publicOffers,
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
  const [mode, setMode] = useState<"actions" | "edit" | "compare" | "public">();
  const [selected, setSelected] = useState<string>();
  const [comparedOffer, setComparedOffer] = useState<string>();
  const [input, setInput] = useState("");
  const [candidate, setCandidate] = useState<NonNullable<Cart["promo"]>["alternative"]>();
  const [error, setError] = useState("");
  const [rejectedCode, setRejectedCode] = useState("");
  const key = useRef<{ value: string; key: string }>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLFormElement>(null);
  const { promo } = cart;
  const personalOffers = usePersonalCartOffers(personalOffersEnabled ? cart.revision : undefined);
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
    publicOffers?.refresh();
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
        setInput("");
        close();
      }
    } catch (failure) {
      if (publicOfferId) publicOffers?.refresh();
      const details = failure instanceof HttpError ? failure.details : null;
      const promo =
        details && typeof details === "object" && "promo" in details ? (details.promo as Cart["promo"]) : undefined;
      if (promo?.reason) {
        setRejectedCode(code.trim().toUpperCase());
        setCandidate(undefined);
        setMode("edit");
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
      <CartReferral cart={cart} currency={currency} enabled={personalOffersEnabled} choose={() => openOffers()} />
      <PublicPromoTriggers
        {...{ publicOffers, currency }}
        hasPersonal={personalOffersEnabled && !!personalOffers.data?.length}
        hint={promo?.hint}
        currentCode={promo?.code}
        open={openOffers}
      />
      <ListItem
        ref={trigger}
        variant="plain"
        title={promo?.code ?? "Промокод"}
        ariaLabel={promo?.code}
        subtitle={
          promo?.reason === "applied"
            ? promo.offerType === "discount"
              ? "Применён к товарам без скидки"
              : "Промокод применён"
            : undefined
        }
        icon={<Ticket size={22} />}
        disabled={disabled}
        onClick={() => {
          setError("");
          setCandidate(undefined);
          setMode(promo?.alternative ? "compare" : promo?.code ? "actions" : "edit");
        }}
      />
      {promo?.alternative && <p className="text-caption">Выберите код для объединённой корзины</p>}
      {promo?.personalSelectionUnavailable && (
        <p role="status">Выбранная скидка недоступна. Выбрана наиболее выгодная.</p>
      )}
      {promoMessage(promo, currency) && (
        <p className="text-caption text-muted-foreground">{promoMessage(promo, currency)}</p>
      )}
      {personalOffersEnabled && promo?.telegramHint && (
        <p className="text-caption text-muted-foreground">Войдите через Telegram для скидки на первый заказ</p>
      )}
      <Divider />
      <Sheet
        open={!!mode}
        unmountOnClose
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) close();
        }}
        returnFocus={trigger}
        title={promoSheetTitle(mode, !!selected)}
        onBack={mode === "public" && selected ? () => openOffers() : undefined}
        form
      >
        <div className="space-y-3">
          {personalOffersEnabled && mode === "public" && !selected && (
            <PersonalCartOffers cart={cart} currency={currency} />
          )}
          {mode === "public" && publicOffers && (
            <PublicCartPromos
              {...{ cart, currency }}
              {...publicOffers}
              hasPersonal={personalOffersEnabled && !!personalOffers.data?.length}
              selected={selected}
              open={(id) => {
                setSelected(id);
                publicOffers.refresh();
              }}
              apply={(offer) => {
                if (offer.code)
                  void submit(
                    promo?.code && promo.code !== offer.code ? "compare" : "apply",
                    offer.code,
                    undefined,
                    offer.id,
                  );
              }}
              retry={publicOffers.failed ? publicOffers.refresh : undefined}
              manual={() => setMode("edit")}
              pending={mutation.isPending}
            />
          )}
          {mode === "actions" && (
            <>
              <Button full onClick={() => setMode("edit")}>
                Заменить
              </Button>
              <Button full variant="secondary" loading={mutation.isPending} onClick={() => void submit("remove")}>
                Убрать
              </Button>
            </>
          )}
          {mode === "edit" && (
            <form
              ref={field}
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (canSubmit) void submit(promo?.code ? "compare" : "apply");
              }}
            >
              <Input
                label="Промокод"
                autoComplete="off"
                placeholder="Введите промокод"
                maxLength={40}
                value={input}
                error={error}
                onChange={(event) => {
                  setInput(event.target.value);
                  setError("");
                }}
              />
              <Button full type="submit" disabled={!canSubmit} loading={mutation.isPending}>
                Применить
              </Button>
            </form>
          )}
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
          {error && mode !== "edit" && <p role="alert">{error}</p>}
        </div>
      </Sheet>
    </>
  );
}
