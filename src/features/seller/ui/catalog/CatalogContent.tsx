import { lazy, Suspense } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerGroupKind } from "../../../../shared/contracts/seller-catalog";
import { EmptyState } from "../../../../ui/EmptyState";
import { loadSellerMaterials } from "../../../materials";
import { loadSellerReviews } from "../../../reviews";
import { useCatalogAccess } from "../../catalog-api";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { GroupRoute, ProductRoute } from "./CatalogEditorRoutes";
import { CatalogGroups } from "./CatalogGroups";
import { CatalogProductOrder } from "./CatalogProductOrder";
import { CatalogProducts } from "./CatalogProducts";
import { Showcase } from "./Showcase";
import { ShowcaseCategories } from "./ShowcaseCategories";

const Reviews = lazy(() => loadSellerReviews().then((m) => ({ default: m.SellerReviews })));
const MaterialRoutes = lazy(() => loadSellerMaterials().then((m) => ({ default: m.MaterialRoutes })));

export function CatalogContent({
  store,
  id,
  type,
  frame,
  storefront,
  canReadSales,
  account,
  promoZone,
}: {
  store: string;
  type:
    | "product-order"
    | "reviews"
    | "products"
    | SellerGroupKind
    | "showcase"
    | "home-categories"
    | "collections"
    | "banners";
  id?: string;
  frame: CatalogFrame;
  storefront: string;
  canReadSales: boolean;
  account: string;
  promoZone?: string;
}) {
  const access = useCatalogAccess(store);
  const visible = access.data;
  if (!visible || access.isError)
    return frame(
      <QueryBoundary query={access} template="list">
        {() => null}
      </QueryBoundary>,
    );
  const { currency, canWrite } = visible;
  const withAccess: CatalogFrame = (children, footer, header) =>
    frame(
      <>
        {!canWrite && type !== "showcase" && <p className="text-meta text-muted-foreground">Только просмотр</p>}
        {children}
      </>,
      canWrite ? footer : undefined,
      header,
    );
  if (type === "collections" || type === "banners")
    return canWrite ? (
      <Suspense fallback={null}>
        <MaterialRoutes
          store={store}
          account={account}
          kind={type}
          id={id}
          frame={withAccess}
          storefront={storefront}
        />
      </Suspense>
    ) : (
      frame(<EmptyState title="Недостаточно прав" />)
    );
  if (type === "reviews")
    return canWrite ? (
      <Suspense fallback={null}>
        <Reviews store={store} account={account} frame={frame} />
      </Suspense>
    ) : (
      frame(<EmptyState title="Нет доступа к отзывам" />)
    );
  if (type === "showcase") return <Showcase store={store} canWrite={canWrite} frame={withAccess} />;
  if (type === "home-categories")
    return !canWrite ? (
      frame(<EmptyState title="Недостаточно прав" />)
    ) : id ? (
      <GroupRoute
        store={store}
        id={id}
        kind="categories"
        showcase
        canWrite={canWrite}
        storefront={storefront}
        frame={withAccess}
      />
    ) : (
      <ShowcaseCategories store={store} frame={withAccess} />
    );
  if (type === "product-order")
    return <CatalogProductOrder store={store} currency={currency} canWrite={canWrite} frame={withAccess} />;
  if (type === "products")
    return id ? (
      <ProductRoute
        key={`${store}:${id}`}
        store={store}
        id={id}
        currency={currency}
        promoZone={promoZone}
        canWrite={canWrite}
        storefront={storefront}
        frame={withAccess}
      />
    ) : (
      <CatalogProducts
        store={store}
        currency={currency}
        canWrite={canWrite}
        canReadSales={canReadSales}
        frame={withAccess}
      />
    );
  return id ? (
    <GroupRoute store={store} id={id} kind={type} canWrite={canWrite} storefront={storefront} frame={withAccess} />
  ) : (
    <CatalogGroups store={store} kind={type} canWrite={canWrite} frame={withAccess} />
  );
}
