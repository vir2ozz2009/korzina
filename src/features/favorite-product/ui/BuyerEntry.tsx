import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Heart, Star } from "lucide-react";
import { useState } from "react";
import type { FavoriteProductStatus } from "../../../shared/contracts/favorite-product";
import { fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { FavoriteMark } from "../../../ui/FavoriteMark";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { useContact } from "../../contact";
import { type PublicTerms, useFavoritePrices, useFavoriteStatus, usePublicTerms } from "../api";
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
  status,
}: {
  terms: PublicTerms;
  close: () => void;
  begin?: () => void;
  label?: string;
  status?: FavoriteProductStatus;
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
        {!terms.program ? (
          <p>Программа отключена</p>
        ) : (
          <>
            <Conditions buyer {...terms} terms={terms.program} />
            {status?.participation && <Progress value={status.participation} currency={terms.currency} />}
            <p>
              Скидка на один выбранный товар. На одну единицу применяется одна товарная скидка — наиболее выгодная
              допустимая.
            </p>
            <p className="favorite-muted">
              Цена может измениться к моменту покупки. Выбор не добавляет товар в корзину. Избранное сохраняется
              отдельно.
            </p>
          </>
        )}
        <Button
          full
          variant="secondary"
          disabled={!!begin && !!status && !status.canChoose}
          onClick={terms.program ? (begin ?? close) : close}
        >
          {terms.program ? (label ?? "Понятно") : "Понятно"}
        </Button>
      </div>
    </Sheet>
  );
}
export function FavoriteProfileLink() {
  const q = usePublicTerms(),
    navigate = useNavigate();
  const contact = useContact();
  const prices = useFavoritePrices(!!contact.data?.telegramLinked);
  if (q.error) return <Feedback error={q.error} retry={() => void q.refetch()} />;
  return q.data?.program ? (
    <ListItem
      size="lg"
      variant="plain"
      title="Любимый товар"
      icon={<Star size={22} />}
      value={
        prices.data?.product
          ? `−${fromBasisPoints(q.data.program.rateBps)}% на ${prices.data.product.name.toLocaleLowerCase("ru")}`
          : contact.data?.telegramLinked && prices.isPending
            ? "Загрузка…"
            : prices.isError
              ? "Не удалось загрузить"
              : "Выбрать товар"
      }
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
        <button type="button" data-favorite-trigger="cart-choose" className="cart-favorite-title" onClick={begin}>
          Выберите любимый товар <ChevronRight size={18} />
        </button>
      </div>
      {children ??
        (guest ? (
          <>
            <p className="favorite-muted">Войдите через Telegram, чтобы выбрать любимый товар</p>
            <button type="button" data-favorite-trigger="cart-login" className="favorite-text-link" onClick={begin}>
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
  const start = useStartChoice();
  const [open, setOpen] = useState(false);
  if (terms.error) return <Feedback error={terms.error} retry={() => void terms.refetch()} />;
  if (open && terms.data && !terms.data.program)
    return <FavoriteTermsSheet terms={terms.data} close={() => setOpen(false)} />;
  if (assigned || !terms.data?.program || (linked && status.data?.hasSelection) || terms.isError) return null;
  if (!contact.data || (linked && !status.data)) {
    const q = contact.error ? contact : status;
    return q.error ? (
      <Feedback error={q.error} retry={() => void q.refetch()} />
    ) : (
      <section className="cart-favorite-prompt" aria-busy="true" aria-label="Загрузка предложения любимого товара">
        <SkeletonBlock className="h-10" />
      </section>
    );
  }
  return (
    <>
      <ListItem
        variant="plain"
        title="Любимый товар"
        data-favorite-trigger="cart"
        subtitle="Выбрать товар"
        icon={<Heart size={22} className="text-primary-text" />}
        onClick={() => setOpen(true)}
      />
      {open && (
        <FavoriteTermsSheet
          terms={terms.data}
          close={() => setOpen(false)}
          begin={() => start()}
          label="Выбрать товар"
          status={status.data}
        />
      )}
    </>
  );
}
