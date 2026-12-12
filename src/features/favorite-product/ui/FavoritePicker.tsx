import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { useToast } from "../../../app/shell/ToastProvider";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import type { FavoriteChoiceInput, FavoriteProductStatus } from "../../../shared/contracts/favorite-product";
import { fromBasisPoints } from "../../../shared/money";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { SearchField } from "../../../ui/SearchField";
import { Sheet } from "../../../ui/Sheet";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import {
  buyerRequest,
  favoriteKey,
  useConfirmation,
  useFavoriteActor,
  useFavoriteProducts,
  useFavoriteStatus,
  usePublicTerms,
} from "../api";
import { noteChoiceSuccess, useChoiceBack } from "../buyer-return";
import { useFavoriteCommand } from "../command";
import { FavoriteTermsSheet } from "./BuyerEntry";
import { ChoiceRow } from "./ChoiceRow";
import { Progress, shortDuration } from "./Conditions";
import { Confirmation } from "./Confirmation";
import { Feedback } from "./Feedback";
export function FavoritePicker() {
  const contact = useContact(),
    terms = usePublicTerms(),
    actor = useFavoriteActor(!!contact.data?.telegramLinked);
  const [login, setLogin] = useState(false);
  if (
    terms.data?.program &&
    !terms.error &&
    !contact.error &&
    !actor.error &&
    contact.data?.telegramLinked &&
    actor.data
  )
    return <Picker key={actor.data + ":" + buyerSessionEpoch()} account={actor.data} />;
  const err = contact.error ? contact : actor.error ? actor : terms;
  return (
    <Screen template="list" header={<Header title="Выберите любимый товар" />}>
      {err.error ? (
        <Feedback error={err.error} retry={() => void err.refetch()} />
      ) : terms.data && !terms.data.program ? (
        <Card>Программа отключена</Card>
      ) : contact.data && (!contact.data.telegramLinked || actor.data === null) ? (
        <>
          <Card>
            <p>Войдите через Telegram, чтобы выбрать любимый товар</p>
            <Button
              onClick={() => {
                startContactLogin("link");
                setLogin(true);
              }}
            >
              Войти через Telegram
            </Button>
          </Card>
          <ContactSheet mode={login ? "link" : undefined} close={() => setLogin(false)} />
        </>
      ) : (
        <Card aria-busy="true" aria-label="Загружаем условия">
          <SkeletonBlock className="h-16" />
        </Card>
      )}
    </Screen>
  );
}
function Picker({ account }: { account: string }) {
  const { variant, renew } = useSearch({ from: "/favorite-product/choose" });
  const id = variant;
  const setId = (next: string | undefined) =>
    void nav({
      to: "/favorite-product/choose",
      search: (prev) => ({ shop: prev.shop, renew, variant: next }),
      replace: true,
      resetScroll: false,
    });
  const [text, setText] = useState(""),
    [termsOpen, setTermsOpen] = useState(false),
    [dismissed, setDismissed] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const terms = usePublicTerms(),
    self = useFavoriteStatus(true),
    list = useFavoriteProducts(text, true),
    confirmation = useConfirmation(id, renew ? "renew" : "choose", true);
  const client = useQueryClient(),
    back = useChoiceBack(),
    toast = useToast(),
    nav = useNavigate();
  const cmd = useFavoriteCommand<FavoriteChoiceInput, FavoriteProductStatus>(
    `${shopKey}:${account}`,
    buyerRequest,
    (next) => {
      noteChoiceSuccess();
      client.setQueryData([...favoriteKey, "self", buyerSessionEpoch()], next);
      void client.invalidateQueries({ queryKey: favoriteKey });
      void client.invalidateQueries({ queryKey: ["shop", shopKey, "cart"] });
      void client.invalidateQueries({ queryKey: ["shop", shopKey, "purchase-summary"] });
      toast("Любимый товар выбран. Он не добавлен в корзину.");
      back();
    },
  );
  const t = self.data?.program ?? terms.data?.program,
    items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const listError = list.error ?? self.error;
  const close = () => {
    if (!cmd.busy) {
      setId(undefined);
      if (cmd.pending) setDismissed(true);
      if (renew && !cmd.pending) back();
      cmd.clear();
    }
  };
  return (
    <Screen template="list" header={<Header title="Выберите любимый товар" onBack={back} />}>
      {t && (
        <Card>
          <h2 className="text-title-3">Скидка {fromBasisPoints(t.rateBps)}% на один товар</h2>
          <p className="favorite-muted">
            {t.startMode === "immediate" ? "Сразу после подтверждения" : "Со следующего дня, 00:00"} ·{" "}
            {shortDuration(t)} · менять раз в {t.changeDays} дн.
          </p>
          {self.data?.participation && (
            <Progress
              value={self.data.participation}
              currency={self.data.currency}
              store={() => void nav({ to: "/catalog" })}
            />
          )}
          <button type="button" className="favorite-text-link" onClick={() => setTermsOpen(true)}>
            Все условия
          </button>
        </Card>
      )}
      <div className="favorite-picker-search">
        <SearchField value={text} onChange={setText} />
      </div>
      {listError ? (
        <Feedback error={listError} retry={() => void (list.error ? list : self).refetch()} />
      ) : list.isPending ? (
        <Card aria-busy="true">Загружаем товары…</Card>
      ) : !items.length ? (
        <Card>
          <h2 className="text-title-3">{text ? "Ничего не найдено" : "Пока нет товаров для выбора"}</h2>
          <Button variant="secondary" onClick={() => (text ? setText("") : void nav({ to: "/catalog" }))}>
            {text ? "Очистить запрос" : "В магазин"}
          </Button>
        </Card>
      ) : (
        <div className="selection-list grid gap-2">
          {list.data &&
            items.map((p) => (
              <ChoiceRow
                key={p.productId}
                p={p}
                currency={list.data.pages[0].currency}
                choose={(id, button) => {
                  trigger.current = button;
                  setId(id);
                }}
              />
            ))}
        </div>
      )}
      {list.hasNextPage && (
        <Button full variant="secondary" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
      <p className="favorite-muted">
        Цена для примера. Выбор действует на все видимые фасовки товара и не добавляет его в корзину.
      </p>
      {termsOpen && terms.data && <FavoriteTermsSheet terms={terms.data} close={() => setTermsOpen(false)} />}
      {cmd.pending && dismissed && (
        <Button full onClick={() => setDismissed(false)}>
          Проверить результат
        </Button>
      )}
      {(!!id || (cmd.pending && !dismissed)) && (
        <Sheet
          open
          returnFocus={trigger}
          title={
            cmd.pending
              ? "Результат не подтверждён"
              : cmd.conflict
                ? "Условия изменились"
                : renew
                  ? "Продлить любимый товар"
                  : "Подтвердите любимый товар"
          }
          onOpenChange={(o) => {
            if (!o) close();
          }}
        >
          {cmd.pending ? (
            <div className="grid gap-3">
              <p>Не удалось подтвердить результат. Проверьте сохранённый выбор.</p>
              <Button full disabled={cmd.wait || cmd.denied} loading={cmd.busy} onClick={() => void cmd.perform()}>
                Проверить
              </Button>
            </div>
          ) : cmd.error ? (
            <Feedback
              error={cmd.error}
              label={cmd.conflict ? "Проверить актуальные условия" : "Повторить"}
              retry={() => {
                cmd.clear();
                void confirmation.refetch();
                void self.refetch();
              }}
            />
          ) : confirmation.error ? (
            <Feedback error={confirmation.error} retry={() => void confirmation.refetch()} />
          ) : confirmation.data ? (
            <Confirmation
              value={confirmation.data}
              select={setId}
              busy={cmd.busy || confirmation.isFetching}
              back={close}
              submit={() => void cmd.perform(confirmation.data?.input)}
            />
          ) : (
            <div role="status" aria-busy="true" aria-label="Загружаем условия">
              <SkeletonBlock className="h-24" />
            </div>
          )}
        </Sheet>
      )}
    </Screen>
  );
}
