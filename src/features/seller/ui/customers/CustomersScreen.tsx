import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { defaultShopTimeZone, formatShopTimestamp } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Chip } from "../../../../ui/Chip";
import { Input } from "../../../../ui/Input";
import { useCabinet } from "../../api";
import { useCustomers } from "../../customer-api";
import type { BatchSelection } from "../../personal-batch-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { TelegramContact } from "./TelegramContact";

export function CustomersScreen() {
  return <SellerOrdersShell title="Покупатели">{(store) => <CustomersList store={store} />}</SellerOrdersShell>;
}
function CustomersList({ store }: { store: string }) {
  const filters = useRouterState({ select: (state) => state.location.search });
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const query = typeof filters.query === "string" ? filters.query : "";
  const inactiveDays = typeof filters.inactiveDays === "string" ? filters.inactiveDays : "";
  const [draft, setDraft] = useState(query);
  const [custom, setCustom] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customError, setCustomError] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [batch, setBatch] = useState<{ selection: BatchSelection; total: number; eligible: number }>();
  const list = useCustomers(store, query, inactiveDays);
  const cabinet = useCabinet(store);
  const shop = cabinet.data?.current;
  const canIssue = !!shop?.promotions && (shop.role === "owner" || shop.teamRole === "manager");
  const navigate = useNavigate();
  function applyFilter(next: string) {
    setSelected([]);
    setAll(false);
    setCustomOpen(false);
    void navigate({
      to: "/seller/customers",
      search: { store, query: query || undefined, inactiveDays: next || undefined },
      replace: true,
    });
  }
  return (
    <>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSelected([]);
          setAll(false);
          void navigate({
            to: "/seller/customers",
            search: { store, query: draft.trim() || undefined, inactiveDays: inactiveDays || undefined },
            replace: true,
          });
        }}
      >
        <Input label="Поиск по имени или телефону" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" variant="secondary" full>
          Найти
        </Button>
      </form>
      <section className="space-y-2">
        <p className="text-small text-muted-foreground">Не покупали более</p>
        <div className="flex flex-wrap gap-2">
          {["", "30", "60", "90"].map((days) => (
            <Chip key={days || "all"} selected={inactiveDays === days} onClick={() => applyFilter(days)}>
              {days ? `${days} дней` : "Все"}
            </Chip>
          ))}
          <Chip
            selected={!!inactiveDays && !["30", "60", "90"].includes(inactiveDays)}
            onClick={() => {
              setCustom(inactiveDays);
              setCustomError(false);
              setCustomOpen(true);
            }}
          >
            Другой срок
          </Chip>
        </div>
        {inactiveDays && <p>Более {inactiveDays} дней</p>}
      </section>
      {customOpen && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (/^[1-9]\d*$/u.test(custom) && Number.isSafeInteger(Number(custom))) applyFilter(custom);
            else setCustomError(true);
          }}
        >
          <Input
            label="Количество дней"
            inputMode="numeric"
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setCustomError(false);
            }}
            error={
              customError || (custom && (!/^[1-9]\d*$/u.test(custom) || !Number.isSafeInteger(Number(custom))))
                ? "Укажите целое число дней больше нуля"
                : undefined
            }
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
      {list.data && <p>Покупателей: {list.data.pages[0].totalCount}</p>}
      {canIssue && !selecting && (
        <>
          <p>Чтобы выдать предложение нескольким</p>
          <Button variant="secondary" onClick={() => setSelecting(true)}>
            Выбрать покупателей
          </Button>
        </>
      )}
      {selecting && (
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setAll(true);
              setSelected([]);
            }}
          >
            Всех по фильтру · {list.data?.pages[0].totalCount ?? 0}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setSelecting(false);
              setAll(false);
              setSelected([]);
            }}
          >
            Отмена
          </Button>
        </>
      )}
      {list.data?.pages
        .flatMap((page) => page.items)
        .map((item) => (
          <div key={item.id} className="rounded-xl bg-card p-3">
            <div className="flex flex-wrap items-center gap-x-2">
              {selecting ? (
                <label className="flex min-h-11 min-w-0 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={all || selected.includes(item.id)}
                    disabled={all}
                    onChange={(event) =>
                      setSelected((previous) =>
                        event.target.checked ? [...previous, item.id] : previous.filter((value) => value !== item.id),
                      )
                    }
                  />
                  <span className="wrap-anywhere">{item.displayName}</span>
                </label>
              ) : (
                <button
                  type="button"
                  className="min-h-11 text-left text-label wrap-anywhere"
                  onClick={() => {
                    rememberCustomerSource(`/seller/customers/${encodeURIComponent(item.id)}`, currentHref);
                    void navigate({ to: "/seller/customers/$id", params: { id: item.id }, search: { store } });
                  }}
                >
                  {item.displayName}
                </button>
              )}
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
      {selecting && (
        <Button
          full
          disabled={all ? !list.data?.pages[0].totalCount : !selected.length}
          onClick={() =>
            setBatch(
              all
                ? {
                    selection: {
                      type: "all",
                      query,
                      inactiveDays: inactiveDays ? Number(inactiveDays) : null,
                      revision: list.data?.pages[0].revision ?? "",
                      filterDate: list.data?.pages[0].filterDate ?? "",
                    },
                    total: list.data?.pages[0].totalCount ?? 0,
                    eligible: list.data?.pages[0].eligibleCount ?? 0,
                  }
                : {
                    selection: { type: "ids", ids: selected },
                    total: selected.length,
                    eligible:
                      list.data?.pages
                        .flatMap((page) => page.items)
                        .filter((item) => selected.includes(item.id) && item.confirmed).length ?? 0,
                  },
            )
          }
        >
          Выдать предложение · {all ? list.data?.pages[0].totalCount : selected.length}
        </Button>
      )}
      {batch && (
        <PersonalOfferForm
          store={store}
          id="batch"
          timeZone={shop?.timeZone ?? undefined}
          batch={batch}
          close={() => {
            setBatch(undefined);
            setSelecting(false);
            setAll(false);
            setSelected([]);
          }}
        />
      )}
    </>
  );
}
