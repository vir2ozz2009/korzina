import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { defaultShopTimeZone, formatShopTimestamp } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";
import { Input } from "../../../../ui/Input";
import { useCabinet } from "../../api";
import { useCustomers } from "../../customer-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { TelegramContact } from "./TelegramContact";

export function CustomersScreen() {
  return <SellerOrdersShell title="Покупатели">{(store) => <CustomersList store={store} />}</SellerOrdersShell>;
}
function CustomersList({ store }: { store: string }) {
  const location = useRouterState({ select: (state) => state.location });
  const query = typeof location.search.query === "string" ? location.search.query : "";
  const days = typeof location.search.inactiveDays === "string" ? location.search.inactiveDays : "";
  const [draft, setDraft] = useState(query);
  const [custom, setCustom] = useState(days);
  const [customOpen, setCustomOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const list = useCustomers(store, query, days);
  const shop = useCabinet(store).data?.current;
  const navigate = useNavigate();
  function apply(nextQuery: string, nextDays: string) {
    setCustomOpen(false);
    void navigate({
      to: "/seller/customers",
      search: { store, query: nextQuery || undefined, inactiveDays: nextDays || undefined },
      replace: true,
    });
  }
  return (
    <>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          apply(draft.trim(), days);
        }}
      >
        <Input
          label="Поиск по имени или телефону"
          placeholder="Имя или телефон"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="secondary" full>
          Найти
        </Button>
      </form>
      <section className="space-y-2">
        <p className="text-small text-muted-foreground">Не покупали более</p>
        <div className="flex flex-wrap gap-2">
          {["", "30", "60", "90"].map((d) => (
            <Chip key={d || "all"} selected={days === d} onClick={() => apply(query, d)}>
              {d ? `${d} дней` : "Все"}
            </Chip>
          ))}
          <Chip
            selected={!!days && !["30", "60", "90"].includes(days)}
            onClick={() => {
              setCustom(days);
              setInvalid(false);
              setCustomOpen(true);
            }}
          >
            Другой срок
          </Chip>
        </div>
        {days && <p>Более {days} дней</p>}
      </section>
      {customOpen && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (/^[1-9]\d*$/u.test(custom) && Number.isSafeInteger(Number(custom))) apply(query, custom);
            else setInvalid(true);
          }}
        >
          <Input
            label="Количество дней"
            inputMode="numeric"
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setInvalid(false);
            }}
            error={invalid ? "Укажите целое число дней больше нуля" : undefined}
          />
          <Button type="submit">Показать</Button>
          <Button variant="secondary" onClick={() => setCustomOpen(false)}>
            Отмена
          </Button>
        </form>
      )}
      {list.isPending && <p role="status">Загружаем покупателей…</p>}
      {list.isError && (
        <p role="alert">
          Не удалось загрузить покупателей. {list.error.message}
          <Button variant="secondary" onClick={() => void list.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      {list.data && <p>Совпадений: {list.data.pages[0].totalCount}</p>}
      {list.data?.pages
        .flatMap((page) => page.items)
        .map((item) => (
          <div key={item.id} className="rounded-xl bg-card p-3">
            <div className="flex flex-wrap items-center gap-x-2">
              <button
                type="button"
                className="min-h-11 text-left text-label wrap-anywhere"
                onClick={() => {
                  rememberCustomerSource(`/seller/customers/${encodeURIComponent(item.id)}`, location.href);
                  void navigate({ to: "/seller/customers/$id", params: { id: item.id }, search: { store } });
                }}
              >
                {item.displayName}
              </button>
              <TelegramContact username={item.telegramUsername} />
            </div>
            <p className="text-small text-muted-foreground">
              {[
                item.phone,
                item.confirmed ? "Telegram" : "Гость",
                formatShopTimestamp(Date.parse(item.lastOrderAt), shop?.timeZone ?? defaultShopTimeZone),
                `В работе: ${item.inProgress}`,
                item.id.slice(0, 6),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        ))}
      {list.isSuccess && !list.data.pages[0].items.length && <p>Покупатели не найдены</p>}
      {list.hasNextPage && (
        <Button variant="secondary" full loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </>
  );
}
