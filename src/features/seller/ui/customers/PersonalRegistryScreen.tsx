import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { useToast } from "../../../../app/shell/ToastProvider";
import { defaultShopTimeZone, formatShopTimestamp } from "../../../../shared/datetime";
import { fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Input } from "../../../../ui/Input";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { useCabinet } from "../../api";
import { useCustomerOffers, useOfferRecipients, usePersonalRegistry } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { permanentSummary } from "./permanent-summary";

export function PersonalRegistryScreen() {
  return (
    <SellerOrdersShell title="Личные предложения">
      {(store, _money, _account, timeZone) => <Registry store={store} timeZone={timeZone} />}
    </SellerOrdersShell>
  );
}
function Registry({ store, timeZone }: { store: string; timeZone?: string }) {
  const search = useRouterState({ select: (state) => state.location.search });
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const filter = search.filter === "history" ? "history" : "active";
  const query = typeof search.query === "string" ? search.query : "";
  const [draft, setDraft] = useState(query);
  const [chooser, setChooser] = useState(false);
  const [recipient, setRecipient] = useState<{ id: string; name: string }>();
  const registry = usePersonalRegistry(store, filter, query);
  const toast = useToast();
  const cabinet = useCabinet(store);
  const canIssue = !!cabinet.data?.current?.promotions;
  const navigate = useNavigate();
  return (
    <>
      <label className="block">
        Предложения{" "}
        <select
          className="min-h-11 w-full"
          value={filter}
          onChange={(event) =>
            void navigate({
              to: "/seller/personal-offers",
              search: { store, query: query || undefined, filter: event.target.value as typeof filter },
              replace: true,
            })
          }
        >
          <option value="active">Действующие</option>
          <option value="history">История</option>
        </select>
      </label>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void navigate({
            to: "/seller/personal-offers",
            search: { store, query: draft.trim() || undefined, filter },
            replace: true,
          });
        }}
      >
        <Input label="Имя или телефон" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button full variant="secondary" type="submit">
          Найти
        </Button>
      </form>
      {!canIssue && <p>Включите акции в настройках магазина</p>}
      <Button full disabled={!canIssue} onClick={() => setChooser(true)}>
        Создать
      </Button>
      {registry.isPending && <p role="status">Загружаем предложения…</p>}
      {registry.isError && <p role="alert">Не удалось загрузить предложения. {registry.error.message}</p>}
      {registry.data?.pages
        .flatMap((page) => page.items)
        .map((offer) => (
          <ListItem
            key={offer.id}
            title={offer.recipientName}
            subtitle={[
              offer.recipientPhone,
              offer.terms.discount.type === "percent" ? `${fromBasisPoints(offer.terms.discount.value)}%` : "Скидка",
              offer.status,
            ]
              .filter(Boolean)
              .join(" · ")}
            onClick={() => {
              rememberCustomerSource(`/seller/personal-offers/${encodeURIComponent(offer.id)}`, currentHref);
              void navigate({ to: "/seller/personal-offers/$id", params: { id: offer.id }, search: { store } });
            }}
          />
        ))}
      {registry.hasNextPage && (
        <Button
          full
          variant="secondary"
          loading={registry.isFetchingNextPage}
          onClick={() => void registry.fetchNextPage()}
        >
          Показать ещё
        </Button>
      )}
      {chooser && (
        <RecipientPicker
          store={store}
          timeZone={timeZone}
          close={() => setChooser(false)}
          choose={(person) => {
            setChooser(false);
            setRecipient(person);
          }}
        />
      )}
      {recipient && (
        <RegistryForm
          store={store}
          id={recipient.id}
          name={recipient.name}
          timeZone={timeZone}
          close={() => setRecipient(undefined)}
          onIssued={() => toast("Скидка выдана. Покупатель увидит её в профиле")}
        />
      )}
    </>
  );
}
export function RegistryForm({
  store,
  id,
  name,
  timeZone,
  close,
  onIssued,
  visible,
  onBack,
}: {
  store: string;
  id: string;
  name: string;
  timeZone?: string;
  close: () => void;
  onIssued: () => void;
  visible?: boolean;
  onBack?: () => void;
}) {
  const offers = useCustomerOffers(store, id, true);
  if (offers.isPending) return <p role="status">Загружаем условия…</p>;
  if (offers.isError)
    return (
      <p role="alert">
        Не удалось загрузить условия. <Button onClick={close}>Закрыть</Button>
      </p>
    );
  const permanent = offers.data.permanent;
  return (
    <PersonalOfferForm
      store={store}
      id={id}
      recipientName={name}
      timeZone={timeZone}
      permanent={
        permanent
          ? {
              id: permanent.id,
              revision: permanent.revision,
              label: permanentSummary(permanent.terms),
            }
          : undefined
      }
      close={close}
      onIssued={onIssued}
      visible={visible}
      onBack={onBack}
    />
  );
}
export function RecipientPicker({
  store,
  timeZone,
  close,
  choose,
}: {
  store: string;
  timeZone?: string;
  close: () => void;
  choose: (person: { id: string; name: string }) => void;
}) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const recipients = useOfferRecipients(store, query, true);
  return (
    <Sheet
      open
      title="Выберите покупателя"
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(draft.trim());
        }}
      >
        <Input label="Имя или телефон" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" variant="secondary" full>
          Найти
        </Button>
      </form>
      {recipients.isError && <p role="alert">Не удалось загрузить покупателей. {recipients.error.message}</p>}
      {recipients.data?.pages
        .flatMap((page) => page.items)
        .map((item) => (
          <ListItem
            key={item.id}
            title={item.displayName}
            subtitle={[
              item.phone,
              formatShopTimestamp(item.lastOrderAt, timeZone ?? defaultShopTimeZone),
              item.id.slice(0, 6),
            ]
              .filter(Boolean)
              .join(" · ")}
            onClick={() => choose({ id: item.id, name: item.displayName })}
          />
        ))}
      {recipients.hasNextPage && (
        <Button
          full
          variant="secondary"
          loading={recipients.isFetchingNextPage}
          onClick={() => void recipients.fetchNextPage()}
        >
          Показать ещё
        </Button>
      )}
    </Sheet>
  );
}
