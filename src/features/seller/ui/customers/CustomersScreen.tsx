import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { rememberCustomerSource } from "../../../../app/shell/customer-navigation";
import { useBack } from "../../../../app/shell/useBack";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { useCabinet } from "../../api";
import { useCustomers } from "../../customer-api";
import type { BatchSelection } from "../../personal-batch-api";
import { SellerOrdersShell } from "../orders/SellerOrdersShell";
import { peekBatchResult, takeBatchResult } from "./batch-result-navigation";
import { CustomerAgeFilter } from "./CustomerAgeFilter";
import { CustomerListError } from "./CustomerListError";
import { CustomerRow } from "./CustomerRow";
import { CustomerSearch, searchIsShort } from "./CustomerSearch";
import { PersonalOfferForm } from "./PersonalOfferForm";
import { SavedBatchResult } from "./SavedBatchResult";
export function CustomersScreen() {
  return (
    <SellerOrdersShell title="Покупатели" tabs={false}>
      {(store, _money, _account, _timeZone, orders) => <CustomersList store={store} orders={orders} />}
    </SellerOrdersShell>
  );
}
function CustomersList({ store, orders }: { store: string; orders: boolean }) {
  const filters = useRouterState({ select: (state) => state.location.search });
  const currentHref = useRouterState({ select: (state) => state.location.href });
  const [savedBatch, setSavedBatch] = useState(() => peekBatchResult(currentHref));
  useEffect(() => {
    if (savedBatch) takeBatchResult(currentHref);
  }, [currentHref, savedBatch]);
  const query = typeof filters.query === "string" ? filters.query : "";
  const winback = filters.source === "winback";
  const minimal = winback && !orders;
  const back = useBack();
  const inactiveDays = typeof filters.inactiveDays === "string" ? filters.inactiveDays : "";
  const [resetNotice, setResetNotice] = useState("");
  const shortQuery = searchIsShort(query);
  const [selecting, setSelecting] = useState(winback);
  const [selected, setSelected] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [batch, setBatch] = useState<{ selection: BatchSelection; total: number; eligible: number }>();
  const list = useCustomers(store, query, inactiveDays, !shortQuery, minimal);
  const cabinet = useCabinet(store);
  const shop = cabinet.data?.current;
  const canIssue = !!shop?.promotions && (shop.role === "owner" || shop.teamRole === "manager");
  const navigate = useNavigate();
  function applyFilter(next: string) {
    if (next !== inactiveDays) {
      if (all || selected.length) setResetNotice("Выбор сброшен: изменён фильтр");
      setSelected([]);
      setAll(false);
    }
    void navigate({
      to: "/seller/customers",
      search: {
        store,
        source: winback ? "winback" : undefined,
        query: query || undefined,
        inactiveDays: next || undefined,
      },
      replace: true,
    });
  }
  return (
    <>
      <CustomerAgeFilter value={inactiveDays} apply={applyFilter} />
      {!shortQuery && list.isPending && <p role="status">Загружаем покупателей…</p>}
      {!shortQuery && list.isError && (
        <CustomerListError message={list.error.message} retry={() => void list.refetch()} />
      )}
      {!shortQuery && list.data && <p>Совпадений: {list.data.pages[0].totalCount}</p>}
      <CustomerSearch
        value={query}
        change={(value) => {
          if (all || selected.length) setResetNotice("Выбор сброшен: изменён поиск");
          setSelected([]);
          setAll(false);
          void navigate({
            to: "/seller/customers",
            search: {
              store,
              source: winback ? "winback" : undefined,
              query: value || undefined,
              inactiveDays: inactiveDays || undefined,
            },
            replace: true,
          });
        }}
      />
      {(shortQuery || resetNotice) && (
        <p role="status">{shortQuery ? "Введите минимум 2 буквы или 4 цифры" : resetNotice}</p>
      )}
      {canIssue && !selecting && (
        <Button
          full
          variant="soft"
          icon={<Users size={20} />}
          className="whitespace-normal"
          onClick={() => setSelecting(true)}
        >
          Выдать скидку нескольким покупателям
        </Button>
      )}
      {selecting && (
        <>
          <p>Выбрано {all ? (list.data?.pages[0].totalCount ?? 0) : selected.length}</p>
          <Button
            variant="secondary"
            disabled={shortQuery || !list.isSuccess || !list.data.pages[0].totalCount}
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
              if (winback) back();
              else setSelecting(false);
              setAll(false);
              setSelected([]);
            }}
          >
            Отмена
          </Button>
        </>
      )}
      {!shortQuery &&
        list.data?.pages
          .flatMap((page) => page.items)
          .map((item) => (
            <CustomerRow
              key={item.id}
              item={item}
              timeZone={shop?.timeZone ?? defaultShopTimeZone}
              selecting={selecting}
              checked={all || selected.includes(item.id)}
              all={all}
              select={(checked) =>
                setSelected((previous) =>
                  checked ? [...previous, item.id] : previous.filter((value) => value !== item.id),
                )
              }
              open={() => {
                rememberCustomerSource(`/seller/customers/${encodeURIComponent(item.id)}`, currentHref);
                void navigate({ to: "/seller/customers/$id", params: { id: item.id }, search: { store } });
              }}
            />
          ))}
      {!shortQuery && list.isSuccess && !list.data.pages[0].items.length && (
        <p>
          {query || inactiveDays
            ? "Ничего не найдено. Попробуйте другое имя или телефон"
            : "Покупатели появятся после первого заказа"}
        </p>
      )}
      {!shortQuery && list.hasNextPage && (
        <Button variant="secondary" full loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
      {selecting && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-(--content-max) bg-card px-3 pt-3 pb-[max(0.75rem,var(--safe-bottom))]">
          <Button
            full
            disabled={shortQuery || !list.isSuccess || (all ? !list.data?.pages[0].totalCount : !selected.length)}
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
        </div>
      )}
      {savedBatch && <SavedBatchResult store={store} id={savedBatch} close={() => setSavedBatch(undefined)} />}
      {batch && (
        <PersonalOfferForm
          store={store}
          id="batch"
          timeZone={shop?.timeZone ?? undefined}
          batch={batch}
          close={() => {
            setBatch(undefined);
            if (winback) back();
            else setSelecting(false);
            setAll(false);
            setSelected([]);
          }}
        />
      )}
    </>
  );
}
