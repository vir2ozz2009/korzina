import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { useContact } from "../../contact";
import { type PublicTerms, useFavoriteStatus, usePublicTerms } from "../api";
import { saveChoiceOrigin, useChoiceReturn } from "../buyer-return";
import { Conditions, Progress } from "./Conditions";
import { Feedback } from "./Feedback";
export function useStartChoice() {
  useChoiceReturn();
  const navigate = useNavigate();
  return (variant?: string, renew = false) => {
    saveChoiceOrigin();
    void navigate({
      to: "/favorite-product/choose",
      search: (prev) => ({ shop: prev.shop, variant, renew: renew || undefined }),
    });
  };
}
export function FavoriteTermsSheet({
  terms,
  close,
  begin,
  label,
}: {
  terms: PublicTerms;
  close: () => void;
  begin?: () => void;
  label?: string;
}) {
  return (
    <Sheet
      open
      title="Условия любимого товара"
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <div className="grid gap-4">
        {terms.program && <Conditions {...terms} terms={terms.program} />}
        <p>
          Скидка на один выбранный товар. На одну единицу применяется одна товарная скидка — наиболее выгодная
          допустимая.
        </p>
        <p className="favorite-muted">
          Цена может измениться к моменту покупки. Выбор не добавляет товар в корзину. Избранное сохраняется отдельно.
        </p>
        <Button full variant="secondary" onClick={begin ?? close}>
          {label ?? "Понятно"}
        </Button>
      </div>
    </Sheet>
  );
}
export function FavoriteProfileLink() {
  const q = usePublicTerms(),
    navigate = useNavigate();
  return q.data?.program && !q.isError ? (
    <ListItem
      title="Любимый товар"
      icon={<FavoriteMark />}
      onClick={() => void navigate({ to: "/profile/favorite-product" })}
    />
  ) : null;
}
export function Prompt({
  rate,
  tomorrow,
  guest,
  begin,
  children,
}: {
  rate: number;
  tomorrow: boolean;
  guest?: boolean;
  begin: () => void;
  children?: React.ReactNode;
}) {
  return (
    <section className="cart-favorite-prompt" aria-label="Предложение выбора любимого товара">
      <div className="cart-favorite-heading">
        <FavoriteMark />
        <button type="button" data-favorite-trigger className="cart-favorite-title" onClick={begin}>
          Выберите любимый товар <ChevronRight size={18} />
        </button>
      </div>
      {children ??
        (guest ? (
          <>
            <p className="favorite-muted">Войдите через Telegram, чтобы выбрать любимый товар</p>
            <button type="button" className="favorite-text-link" onClick={begin}>
              Войти через Telegram
            </button>
          </>
        ) : (
          <p className="favorite-muted">
            Скидка {fromBasisPoints(rate)}% на один товар · {tomorrow ? "со следующего дня" : "сразу после выбора"}
          </p>
        ))}
    </section>
  );
}
export function CartFavorite({ assigned }: { assigned: boolean }) {
  const terms = usePublicTerms(),
    active = !!terms.data?.program,
    contact = useContact(active && !assigned);
  const linked = !!contact.data?.telegramLinked;
  const status = useFavoriteStatus(active && linked && !assigned);
  const start = useStartChoice(),
    navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (assigned || !terms.data?.program || (linked && status.data?.hasSelection) || terms.isError) return null;
  if (!contact.data || (linked && !status.data)) {
    const q = contact.error ? contact : status;
    return q.error ? (
      <Feedback error={q.error} retry={() => void q.refetch()} />
    ) : (
      <section className="cart-favorite-prompt" aria-busy="true" aria-label="Загрузка предложения любимого товара" />
    );
  }
  const t = terms.data.program;
  return (
    <>
      <Prompt rate={t.rateBps} tomorrow={t.startMode === "next-day"} guest={!linked} begin={() => setOpen(true)}>
        {linked && status.data?.participation && status.data.participation.missingMinor !== 0 ? (
          <Progress
            value={status.data.participation}
            currency={status.data.currency}
            store={() => void navigate({ to: "/catalog" })}
          />
        ) : undefined}
      </Prompt>
      {open && (
        <FavoriteTermsSheet
          terms={terms.data}
          close={() => setOpen(false)}
          begin={() => start()}
          label="Выбрать товар"
        />
      )}
    </>
  );
}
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
  if (!t || terms.isError || (t.assortment.mode === "selected" && !t.assortment.productIds.includes(id))) return null;
  return (
    <section className="favorite-product-entry grid gap-3">
      <div className="favorite-badge">
        <FavoriteMark />
        <div>
          <strong>
            {selected?.replace("Будет любимым с", "Выбран с") ??
              `Скидка ${fromBasisPoints(t.rateBps)}% на любимый товар`}
          </strong>
          <p className="favorite-muted">
            {selected && reason === "Цена по акции"
              ? "Применена более выгодная акция. Выбор сохранён."
              : "Условия и даты покажем до подтверждения."}
          </p>
        </div>
      </div>
      <Button data-favorite-trigger full variant="soft" onClick={() => setOpen(true)}>
        {selected ? "Условия любимого товара" : "Выбрать любимым"}
      </Button>
      {open && (
        <FavoriteTermsSheet
          terms={terms.data!}
          close={() => setOpen(false)}
          begin={selected ? undefined : () => start(variant)}
          label={selected ? undefined : "Выбрать товар"}
        />
      )}
    </section>
  );
}
