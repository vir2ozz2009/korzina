import { useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { HomeTemplate } from "../../../app/templates/HomeTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import { HttpError } from "../../../shared/http-error";
import { AboutStore } from "../../../ui/AboutStore";
import { ErrorState } from "../../../ui/AsyncErrorState";
import { Button } from "../../../ui/Button";
import { StoreHeader } from "../../../ui/StoreHeader";
import { useCart } from "../../cart";
import { HomeMaterialSlots, type HomeMaterialSlotsValue } from "../../materials";
import { ActiveOrders } from "../../orders";
import { useCatalog, useOffers } from "../api";
import { HomeView } from "./HomeView";
import { OrderingBanner } from "./OrderingBanner";
import { toTiles } from "./toTiles";

const VariantsSheet = lazy(() => import("./VariantsSheet").then((module) => ({ default: module.VariantsSheet })));
const QuickHome = lazy(() => import("./QuickHome").then((module) => ({ default: module.QuickHome })));

export function HomeScreen() {
  const [version, setVersion] = useState<number>();
  const catalog = useCatalog(version, true);
  const document = catalog.data?.pages[0];
  const items = catalog.data?.pages.flatMap((page) => page.items) ?? [];
  const offers = useOffers(catalog.data?.pages ?? []);
  const cart = useCart();
  const [materialSlots, setMaterialSlots] = useState<HomeMaterialSlotsValue>();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { variants?: string };
  const products = storefrontProducts(items, offers.data?.items ?? []);
  const error = catalog.error ?? offers.error;
  const reordered =
    catalog.isFetchNextPageError && catalog.error instanceof HttpError && catalog.error.code === "VERSION_CONFLICT";
  const pending = catalog.isPending || (items.length > 0 && offers.isPending && !products.length);
  const query = {
    data: pending || ((catalog.isError || offers.isError) && !products.length) ? undefined : products,
    isPending: pending,
    isError: catalog.isError || offers.isError,
    error,
    refetch: () => Promise.all([catalog.refetch(), offers.refetch()]),
  };
  const mismatch = offers.data && document && offers.data.catalogVersion > document.catalogVersion;
  // Switch to the exact public version supplied by live rather than the discovery alias.
  const liveVersion = offers.data?.catalogVersion;
  useEffect(() => {
    if (mismatch && liveVersion !== version) setVersion(liveVersion);
  }, [mismatch, liveVersion, version]);
  return (
    <div className="q145-home">
      <Suspense fallback={null}>
        <HomeMaterialSlots enabled={document?.hasMaterials ?? false} onChange={setMaterialSlots} />
      </Suspense>
      <HomeTemplate
        title={bootstrap?.name ?? "Магазин"}
        header={
          <StoreHeader
            name={bootstrap?.name ?? "Магазин"}
            logo={bootstrap?.profile?.logo?.src}
            logoShape={bootstrap?.profile?.logo?.shape}
            onAbout={() => void navigate({ to: "/about" })}
            onChat={() => void navigate({ to: "/chats" })}
            onProfile={() => void navigate({ to: "/profile" })}
          />
        }
        after={<AboutStore onClick={() => void navigate({ to: "/about" })} />}
        state={{
          query,
          empty: !pending && !products.length && !catalog.hasNextPage && !materialSlots?.available,
          emptyTitle: "Товары скоро появятся",
          emptyDescription: "Загляните чуть позже — здесь появятся товары.",
        }}
        sections={[
          <OrderingBanner key="order-banner" />,
          <ActiveOrders key="active-orders" />,
          <HomeView
            key="catalog"
            banners={materialSlots?.banners}
            quick={
              <Suspense fallback={null}>
                <QuickHome />
              </Suspense>
            }
            collections={materialSlots?.collections}
            allProductsHref="/catalog"
            categories={(document?.categories ?? [])
              .filter((category) => !category.parentId && category.hasProducts)
              .map((category) => ({ ...category, image: category.image ?? undefined }))}
            products={
              offers.data
                ? toTiles({
                    products,
                    currency: offers.data.currency,
                    cart,
                    choose: (id) =>
                      void navigate({
                        to: "/",
                        search: (previous) => ({ ...previous, variants: id }),
                        resetScroll: false,
                      }),
                  })
                : []
            }
            moreProducts={
              reordered ? (
                <div className="space-y-2">
                  <p role="status">Каталог обновился. Обновите список.</p>
                  <Button full variant="secondary" onClick={() => void offers.refetch()}>
                    Обновить список
                  </Button>
                </div>
              ) : catalog.isFetchNextPageError ? (
                <ErrorState error={catalog.error} onRetry={() => void catalog.fetchNextPage()} />
              ) : catalog.hasNextPage ? (
                <Button
                  full
                  variant="secondary"
                  loading={catalog.isFetchingNextPage}
                  onClick={() => void catalog.fetchNextPage()}
                >
                  Показать ещё
                </Button>
              ) : undefined
            }
            brands={(document?.brands ?? []).filter((brand) => brand.hasProducts)}
          />,
          cart.query.isError && (
            <ErrorState key="cart-error" error={cart.query.error} onRetry={() => void cart.query.refetch()} />
          ),
        ]}
      />
      {search.variants && (
        <Suspense fallback={null}>
          <VariantsSheet id={search.variants} />
        </Suspense>
      )}
    </div>
  );
}
