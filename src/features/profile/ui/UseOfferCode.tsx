import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { Cart } from "../../../shared/contracts/cart";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { ComparePromoCodes, useCart, usePromoCart } from "../../cart";

type Alternative = NonNullable<NonNullable<Cart["promo"]>["alternative"]>;
export function UseOfferCode({ code, publicOfferId }: { code: string; publicOfferId?: string }) {
  const { query } = useCart();
  const cart = query.data;
  const mutation = usePromoCart();
  const navigate = useNavigate();
  const [alternative, setAlternative] = useState<Alternative>();
  const [error, setError] = useState("");
  const key = useRef<{ payload: string; value: string }>(undefined);
  async function submit(compare: boolean, compared?: Alternative) {
    if (!cart || mutation.isPending) return;
    const input = compare
      ? { promoAction: "compare" as const, code, publicOfferId, expectedRevision: cart.revision }
      : {
          promoAction: "apply" as const,
          code,
          publicOfferId,
          expectedRevision: cart.revision,
          comparedTotal: compared?.totalMinor,
          comparedDeliveryMinor: compared?.deliveryMinor,
        };
    const payload = JSON.stringify(input);
    if (key.current?.payload !== payload) key.current = { payload, value: crypto.randomUUID() };
    setError("");
    try {
      const result = await mutation.mutateAsync({ input, key: key.current.value });
      key.current = undefined;
      if (compare) {
        if (!result.promo?.alternative || result.promo.alternative.reason === "unknown")
          throw new Error("Код не найден");
        setAlternative(result.promo.alternative);
      } else void navigate({ to: "/cart" });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось применить код");
    }
  }
  return (
    <>
      <Button
        full
        variant="secondary"
        loading={mutation.isPending}
        disabled={!cart}
        onClick={() => void submit(!!cart?.promo?.code && cart.promo.code !== code)}
      >
        Использовать
      </Button>
      {error && <p role="alert">{error}</p>}
      {alternative && cart?.currency && (
        <Sheet
          open
          title="Сравнить промокоды"
          onOpenChange={(open) => {
            if (!open && !mutation.isPending) setAlternative(undefined);
          }}
        >
          <ComparePromoCodes
            code={cart.promo?.code}
            totalMinor={cart.totalMinor}
            alternative={alternative}
            deliveryMinor={cart.delivery?.feeMinor ?? 0}
            currency={cart.currency}
            pending={mutation.isPending}
            replace={() => void submit(false, alternative)}
            keep={() => setAlternative(undefined)}
          />
          {error && <p role="alert">{error}</p>}
        </Sheet>
      )}
    </>
  );
}
