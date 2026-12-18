import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Header } from "../../../../app/shell/Header";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { Screen } from "../../../../app/shell/Screen";
import { SellerTabs } from "../../../../app/shell/SellerTabs";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { EmptyState } from "../../../../ui/EmptyState";
import { sellerSessionEpoch, useCabinet } from "../../api";
import { downloadTable, useTablesAccess } from "../../tables-api";
import { useTableImport } from "../../useTableImport";
import { CabinetLogin } from "../CabinetLogin";
import { ImportPreview } from "./ImportPreview";
import { OrderPeriod } from "./OrderPeriod";

type Shop = NonNullable<NonNullable<ReturnType<typeof useCabinet>["data"]>["current"]>;
export function TablesScreen() {
  const search = useRouterState({ select: (s) => s.location.search });
  const store = typeof search.store === "string" ? search.store : undefined;
  const cabinet = useCabinet(store),
    tried = useRef(false);
  const current = cabinet.isError ? undefined : cabinet.data?.current;
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  return (
    <Screen
      template="form"
      header={<Header title={login ? "Вход" : "Таблицы"} sellerShop={current ?? null} />}
      after={
        current && <SellerTabs store={current.slug} permissions={current.permissions} promotions={current.promotions} />
      }
    >
      {login ? (
        <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />
      ) : (
        <QueryBoundary query={cabinet} template="form">
          {(data) =>
            data.current ? (
              <Tables
                key={`${sellerSessionEpoch()}:${data.current.id}:${data.telegramId}:${data.current.permissions.join(",")}`}
                shop={data.current}
                account={data.telegramId}
              />
            ) : (
              <EmptyState title="Недостаточно прав" />
            )
          }
        </QueryBoundary>
      )}
    </Screen>
  );
}
function Tables({ shop, account }: { shop: Shop; account: string }) {
  const permitted = (permission: string) => shop.role === "owner" || shop.permissions.some((p) => p === permission);
  const products = permitted("products"),
    imports = products && permitted("stock"),
    exports = permitted("exports");
  const access = useTablesAccess(shop.slug);
  const controller = useTableImport(shop.slug, account);
  const navigate = useNavigate(),
    search = useRouterState({ select: (s) => s.location.search });
  const [periodOpen, setPeriodOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const uploadButton = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null),
    abort = useRef(new AbortController());
  useEffect(() => {
    abort.current = new AbortController();
    return () => abort.current.abort();
  }, []);
  async function download(kind: "products" | "orders", period?: { from: string; to: string }) {
    setBusy(true);
    setMessage("");
    try {
      const result = await downloadTable(shop.slug, kind, abort.current.signal, period);
      if (!abort.current.signal.aborted) setMessage(result?.message ?? "Файл скачан");
    } catch (error) {
      if (!abort.current.signal.aborted) setMessage((error as Error).message);
    } finally {
      if (!abort.current.signal.aborted) setBusy(false);
    }
  }
  if (!access.data)
    return (
      <QueryBoundary query={access} template="form">
        {() => null}
      </QueryBoundary>
    );
  if (!products && !exports) return <EmptyState title="Недостаточно прав" />;
  return (
    <div className="space-y-4">
      {products && (
        <Card className="space-y-3">
          <h2 className="text-title-3">Товары</h2>
          <Button full variant="secondary" disabled={busy} onClick={() => void download("products")}>
            Скачать товары
          </Button>
          {imports && (
            <>
              <label className="block text-small" htmlFor="table-file">
                Excel (.xlsx), до 10 МБ и 1000 фасовок
              </label>
              <input
                ref={file}
                id="table-file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                disabled={controller.unknown || controller.state.phase !== "idle"}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  if (selected) void controller.upload(selected);
                  event.target.value = "";
                }}
              />
              <Button
                ref={uploadButton}
                full
                disabled={controller.unknown || controller.state.phase !== "idle"}
                onClick={() => file.current?.click()}
              >
                Загрузить
              </Button>
              <div className="space-y-1 text-small text-muted-foreground">
                <p>Пустая ячейка ничего не меняет</p>
                <p>Чтобы убрать с витрины, поставьте „нет“ в „Показывать“</p>
                <p>Строка без отметки Korzina — новый товар</p>
              </div>
              {(controller.state.preview ||
                controller.state.name ||
                controller.state.error ||
                controller.state.phase !== "idle") && (
                <ImportPreview
                  controller={controller}
                  returnFocus={() => uploadButton.current?.focus({ preventScroll: true })}
                  currency={access.data.currency}
                  selectFile={() => file.current?.click()}
                  download={() => void download("products")}
                  openProducts={() =>
                    void navigate({
                      href: `/seller/products?${new URLSearchParams({ store: shop.slug, ...(search.shop && { shop: search.shop }) })}`,
                    })
                  }
                />
              )}
            </>
          )}
        </Card>
      )}
      {exports && (
        <Card className="space-y-3">
          <h2 className="text-title-3">Заказы</h2>
          <Button
            full
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setMessage("");
              setPeriodOpen(true);
            }}
          >
            Скачать заказы
          </Button>
        </Card>
      )}
      {!periodOpen && (
        <p role="status" className="text-small">
          {busy ? "Готовим файл…" : message}
        </p>
      )}
      {exports && (
        <OrderPeriod
          open={periodOpen}
          setOpen={setPeriodOpen}
          timeZone={shop.timeZone ?? defaultShopTimeZone}
          busy={busy}
          message={message}
          download={(period) => void download("orders", period)}
        />
      )}
    </div>
  );
}
