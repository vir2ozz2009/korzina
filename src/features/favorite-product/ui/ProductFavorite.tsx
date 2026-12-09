import { Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { errorKind } from "../../../shared/http-error";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { useContact } from "../../contact";
import { useFavoriteStatus, usePublicTerms } from "../api";
import { FavoriteTermsSheet, useStartChoice } from "./BuyerEntry";
import { dateAt } from "./Conditions";
import { Feedback } from "./Feedback";

export function ProductFavorite({
  id,
  variant,
  selected,
  reason,
}: {
  id: string;
  variant: string;
  selected?: string;
  reason?: string;
}) {
  const terms = usePublicTerms(),
    [open, setOpen] = useState(false),
    start = useStartChoice();
  const t = terms.data?.program;
  const contact = useContact(!!t);
  const linked = !!contact.data?.telegramLinked && errorKind(contact.error) !== "access";
  const status = useFavoriteStatus(!!t && linked);
  const denied = errorKind(status.error) === "access";
  const self = linked && !denied ? status.data : undefined;
  const now = Date.now();
  const current =
    self?.current &&
    self.current.startAt <= now &&
    (self.current.effectiveEndAt === null || self.current.effectiveEndAt > now)
      ? self.current
      : null;
  const future =
    self?.future && (self.future.effectiveEndAt === null || self.future.effectiveEndAt > now) ? self.future : null;
  const own =
    current?.productId === id
      ? "Ваш любимый товар"
      : future?.productId === id
        ? `Выбран с ${dateAt(future.startAt, future.timeZone)}`
        : undefined;
  const confirmed =
    own ??
    (!self && linked && !denied && selected && !selected.includes("срок закончился")
      ? selected.replace("Будет любимым с", "Выбран с")
      : undefined);
  const offer = !!contact.data && !contact.isError && (!linked || (!!self && !status.isError && !current && !future));
  const shown =
    !!t && (!!confirmed || offer) && !(t.assortment.mode === "selected" && !t.assortment.productIds.includes(id));
  const focused = useRef(false);
  useEffect(() => {
    if (!shown && focused.current) {
      document.querySelector<HTMLElement>("#screen-content")?.focus({ preventScroll: true });
      focused.current = false;
    }
  }, [shown]);
  if (terms.error) return <Feedback error={terms.error} retry={() => void terms.refetch()} />;
  if (open && terms.data && !t) return <FavoriteTermsSheet terms={terms.data} close={() => setOpen(false)} />;
  const failed = contact.error ? contact : linked && status.error ? status : undefined;
  if (!shown)
    return (
      <>
        {failed && <Feedback error={failed.error} retry={() => void failed.refetch()} />}
        {open && terms.data && <FavoriteTermsSheet terms={terms.data} close={() => setOpen(false)} />}
      </>
    );
  return (
    <section
      className="favorite-product-entry grid gap-3"
      onFocusCapture={() => {
        focused.current = true;
      }}
      onBlurCapture={() => {
        focused.current = false;
      }}
    >
      <div className="favorite-badge">
        <Star className="text-primary-text" size={22} />
        <div>
          <strong>{confirmed ?? `Скидка ${fromBasisPoints(t.rateBps)}% на любимый товар`}</strong>
          <p className="favorite-muted">
            {confirmed && reason === "Цена по акции"
              ? "Применена более выгодная акция. Выбор сохранён."
              : "Условия и даты покажем до подтверждения."}
          </p>
        </div>
      </div>
      <Button data-favorite-trigger="product-choose" full variant="soft" onClick={() => setOpen(true)}>
        {confirmed ? "Условия любимого товара" : "Выбрать любимым"}
      </Button>
      {open && (
        <FavoriteTermsSheet
          terms={terms.data!}
          close={() => setOpen(false)}
          begin={confirmed ? undefined : () => start(variant)}
          label={confirmed ? undefined : "Выбрать товар"}
        />
      )}
    </section>
  );
}
