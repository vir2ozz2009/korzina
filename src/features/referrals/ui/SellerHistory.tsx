import { Button } from "../../../ui/Button";
import { useCatalogNav } from "../../seller";
import { useSellerReferrals } from "../api";
import { FriendRows } from "./FriendRows";
export function SellerHistory({ store, account }: { store: string; account: string }) {
  const q = useSellerReferrals(store, account, true),
    nav = useCatalogNav(store),
    data = q.data?.pages[0];
  if (q.isError)
    return (
      <p>
        Не удалось загрузить{" "}
        <Button variant="secondary" onClick={() => void q.refetch()}>
          Повторить
        </Button>
      </p>
    );
  if (!data) return <p>Загружаем приглашения…</p>;
  return (
    <FriendRows
      items={q.data?.pages.flatMap((p) => p.items) ?? []}
      currency={data.currency}
      reward={data.program.terms?.rewardMinor ?? 0}
      more={!!q.hasNextPage}
      loading={q.isFetchingNextPage}
      load={() => void q.fetchNextPage()}
      openCustomer={(id) => nav.openCustomer(`/seller/customers/${id}`)}
      openOrder={(n) => nav.open(`/seller/orders/${n}`, { back: nav.location.href })}
    />
  );
}
