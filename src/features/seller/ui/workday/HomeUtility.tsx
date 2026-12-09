import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Package, Users, Wallet } from "lucide-react";
import type { SellerWorkday } from "../../../../shared/contracts/workday";
import { errorKind } from "../../../../shared/http-error";
import { formatMinor } from "../../../../shared/money";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import type { useStockSummary } from "../../catalog-api";
import type { ReceivingPauseState } from "../settings/PauseCard";
import { ReceivingPause } from "../settings/PauseCard";
import { LocalState } from "./HomeLocalState";
import type { HomeGo, HomeShop, OpenHomeOrders } from "./home-types";
export function HomeUtility({
  shop,
  active,
  orders,
  money,
  products,
  ordinary,
  receiving,
  stock,
  data,
  go,
  openOrders,
}: {
  shop: HomeShop;
  active: boolean;
  orders: boolean;
  money: boolean;
  products: boolean;
  ordinary: boolean;
  receiving: ReceivingPauseState;
  stock: ReturnType<typeof useStockSummary>;
  data?: SellerWorkday;
  go: HomeGo;
  openOrders: OpenHomeOrders;
}) {
  const store = shop.slug,
    navigate = useNavigate();
  const amount = (n: number) => formatMinor(n, data?.currency || "VND");
  const stockData = active && products && errorKind(stock.error) !== "access" ? stock.data : undefined;
  const utility =
    (active &&
      (ordinary ||
        (products &&
          (stock.isPending ||
            stock.isError ||
            (stockData?.lowStockCount ?? 0) + (stockData?.outOfStockCount ?? 0) > 0)) ||
        (money && !!data?.debtMinor))) ||
    orders ||
    shop.role === "owner";
  return (
    utility && (
      <div className="sh-utility-list overflow-hidden rounded-xl bg-card px-1 [&>.sh-row-wrap+.sh-row-wrap]:border-t [&>.sh-row-wrap+.sh-row-wrap]:border-border [&_.sh-row-wrap>button]:min-h-13 [&_.sh-row-wrap>button]:rounded-none [&_.sh-row-wrap>button]:px-2.5 [&_.sh-row-wrap>button]:py-1.5 [&_.sh-row-wrap>div]:min-h-13 [&_.sh-row-wrap>div]:rounded-none [&_.sh-row-wrap>div]:px-2.5 [&_.sh-row-wrap>div]:py-1.5">
        {active && ordinary && <ReceivingPause state={receiving} compact />}
        {active &&
          products &&
          (stock.isError || !stockData ? (
            <LocalState loading={stock.isPending} label="остатки" retry={() => void stock.refetch()} />
          ) : (
            stockData.lowStockCount + stockData.outOfStockCount > 0 && (
              <div className="sh-row-wrap sh-stock [&_.text-caption]:text-status-warning-foreground">
                <ListItem
                  size="lg"
                  title="Остатки"
                  icon={
                    <IconSquare tone="plain">
                      <Package size={20} />
                    </IconSquare>
                  }
                  description={[
                    stockData.lowStockCount ? `${stockData.lowStockCount} заканчиваются` : "",
                    stockData.outOfStockCount ? `${stockData.outOfStockCount} нет в наличии` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onClick={() =>
                    go(
                      () =>
                        void navigate({
                          href: `/seller/products?${new URLSearchParams({ store, filter: stockData.outOfStockCount ? "out_of_stock" : "low_stock" })}`,
                        }),
                    )
                  }
                />
              </div>
            )
          ))}
        {money && !!data?.debtMinor && (
          <div className="sh-row-wrap sh-debt [&>button]:grid [&>button]:grid-cols-[2.5rem_minmax(0,1fr)_auto] [&>button]:flex-nowrap [&>button]:gap-2 [&>button>span:nth-child(2)]:min-w-0 [&>button>span:last-child]:ml-0 [&>button>span:last-child]:flex [&>button>span:last-child]:flex-nowrap [&>button>span:last-child]:items-center [&>button>span:last-child]:gap-2 [&>button>span:last-child]:whitespace-nowrap [&_b]:whitespace-nowrap [&_b]:wrap-normal">
            <ListItem
              size="lg"
              title="Долги клиентов"
              icon={
                <IconSquare tone="plain">
                  <Wallet size={20} />
                </IconSquare>
              }
              value={
                <>
                  <b className="text-body-lg tabular-nums">{amount(data.debtMinor)}</b>
                  <ChevronRight size={20} />
                </>
              }
              onClick={() => openOrders(undefined, "debt")}
            />
          </div>
        )}
        {(orders || shop.role === "owner") && (
          <div className="sh-row-wrap sh-customers">
            <ListItem
              size="lg"
              title="Покупатели"
              icon={
                <IconSquare tone="plain">
                  <Users size={20} />
                </IconSquare>
              }
              description="Список, контакты и история покупок"
              onClick={() => go(() => void navigate({ to: "/seller/customers", search: { store } }))}
            />
          </div>
        )}
      </div>
    )
  );
}
