import { useRouterState } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Header } from "../../../../app/shell/Header";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import { Screen } from "../../../../app/shell/Screen";
import { SellerTabs } from "../../../../app/shell/SellerTabs";
import { sellerHistory } from "../../../../app/shell/tab-history";
import { defaultShopTimeZone } from "../../../../shared/datetime";
import { HttpError } from "../../../../shared/http-error";
import { Chip } from "../../../../ui/Chip";
import { EmptyState } from "../../../../ui/EmptyState";
import { IconButton } from "../../../../ui/IconButton";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { useCabinet } from "../../api";
import { CabinetLogin } from "../CabinetLogin";
import { CatalogContent } from "./CatalogContent";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { catalogScreenTitle, catalogSections as sections } from "./catalog-screen-title";
import { useCatalogNav } from "./navigation";

export function SellerCatalogScreen() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  // During a lazy route transition the outgoing component still renders once.
  if (
    !/^\/seller\/(?:reviews|products|product-order|categories|brands|collections|banners|showcase)(?:\/|$)/u.test(path)
  )
    return null;
  return <CatalogScreen />;
}
function CatalogScreen() {
  const nav = useCatalogNav();
  const params = nav.location.pathname.split("/");
  const section = sections.find(([name]) => name === params[2]);
  const homeCategories = params[2] === "showcase" && params[3] === "categories";
  const type =
    params[2] === "product-order"
      ? "product-order"
      : params[2] === "reviews"
        ? "reviews"
        : homeCategories
          ? "home-categories"
          : params[2] === "collections" || params[2] === "banners"
            ? params[2]
            : (section?.[0] ?? "showcase");
  const rawId = params[homeCategories ? 4 : 3];
  const id = rawId ? decodeURIComponent(rawId) : undefined;
  const store = nav.params.get("store") ?? undefined;
  const scopedCategory = nav.params.get("category");
  const scopedBrand = nav.params.get("brand");
  const parent = nav.params.get("parent");
  const cabinet = useCabinet(store);
  const editor = Boolean(id) || type === "showcase";
  const currentHref = nav.location.href;
  useEffect(() => {
    sellerHistory.visit(currentHref);
  }, [currentHref]);
  const [shops, setShops] = useState(false);
  const tried = useRef(false);
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  const denied = cabinet.error instanceof HttpError && cabinet.error.status === 403;
  const title = homeCategories
    ? id
      ? id === "new"
        ? "Новая категория"
        : "Категория"
      : "Категории"
    : catalogScreenTitle(type, id, section?.[1]);

  const frame: CatalogFrame = (children, footer, header) => (
    <div className={`seller-products-165 ${editor ? "[--tab-height:0]" : ""}`}>
      <Screen
        template={id || type === "showcase" ? "form" : "list"}
        header={
          <div
            className={
              type === "product-order"
                ? "app-header order-header"
                : header?.status
                  ? "smm-editor-header bg-card"
                  : type === "products" && !id
                    ? "app-header"
                    : undefined
            }
          >
            {header?.content ?? (
              <Header
                titleClassName={header?.titleClassName}
                hideBack={header?.hideBack}
                catalog
                title={
                  header?.title ??
                  (login
                    ? "Вход"
                    : scopedCategory && !id
                      ? "Товары категории"
                      : scopedBrand && !id
                        ? "Товары бренда"
                        : parent && !id
                          ? "Подкатегории"
                          : title)
                }
                onBack={
                  header?.onBack ??
                  (!id && (scopedCategory || scopedBrand || parent)
                    ? () => {
                        if (scopedCategory || parent)
                          nav.leave(`/seller/categories/${encodeURIComponent(scopedCategory ?? parent ?? "")}`);
                        else nav.leave(`/seller/brands/${encodeURIComponent(scopedBrand ?? "")}`);
                      }
                    : undefined)
                }
                actions={
                  <>
                    {" "}
                    {header?.actions}{" "}
                    {!header?.hideShop && cabinet.data && cabinet.data.shops.length > 1 ? (
                      <IconButton aria-label="Выбрать магазин" onClick={() => setShops(true)}>
                        <ChevronDown size={20} />
                      </IconButton>
                    ) : undefined}{" "}
                  </>
                }
              />
            )}
            {header?.status && <div className="smm-editor-header-status">{header.status}</div>}
            {!header?.hideSections &&
              !homeCategories &&
              !id &&
              section &&
              !nav.params.get("parent") &&
              !nav.params.get("category") &&
              !nav.params.get("brand") && (
                <fieldset
                  aria-label="Разделы каталога"
                  className={`grid grid-cols-3 gap-2 ${type === "products" ? "" : "border-b border-border"} bg-card px-3 pt-1 pb-4`}
                >
                  {sections.map(([name, label]) => (
                    <Chip
                      key={name}
                      selected={type === name}
                      onClick={() => nav.open(`/seller/${name}`, { store: cabinet.data?.current?.slug ?? store })}
                    >
                      {label}
                    </Chip>
                  ))}
                </fieldset>
              )}
          </div>
        }
        after={
          !editor &&
          cabinet.data?.current &&
          !cabinet.isError && (
            <SellerTabs
              store={cabinet.data.current.slug}
              permissions={cabinet.data.current.permissions}
              promotions={cabinet.data.current.promotions}
            />
          )
        }
        footer={footer}
      >
        {children}
        {shops && cabinet.data && (
          <Sheet open title="Магазины" onOpenChange={setShops}>
            {cabinet.data.shops.map((shop) => (
              <ListItem
                key={shop.id}
                title={shop.name}
                subtitle={shop.storefrontUrl}
                onClick={() => {
                  setShops(false);
                  nav.open(type === "showcase" ? "/seller/showcase" : `/seller/${type}`, { store: shop.slug });
                }}
              />
            ))}
          </Sheet>
        )}
      </Screen>
    </div>
  );

  if (login)
    return frame(<CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />);
  if (denied)
    return frame(
      <EmptyState title="Нет доступа к каталогу" action="Мои магазины" onAction={() => nav.open("/seller")} />,
    );
  if (!cabinet.data?.current)
    return frame(
      <QueryBoundary query={cabinet} template="list">
        {() => <EmptyState title="Магазин недоступен" />}
      </QueryBoundary>,
    );
  const current = cabinet.data.current;
  return (
    <CatalogContent
      key={`${current.slug}:${cabinet.data.telegramId}:${type}:${id ?? ""}`}
      store={current.slug}
      storefront={current.storefrontUrl}
      account={cabinet.data.telegramId}
      promoZone={current.promotions ? (current.timeZone ?? defaultShopTimeZone) : undefined}
      canReadSales={current.role === "owner" || (current.permissions?.includes("payments") ?? false)}
      type={type}
      id={id}
      frame={frame}
    />
  );
}
