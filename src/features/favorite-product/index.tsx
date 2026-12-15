import { type ComponentProps, lazy, Suspense } from "react";

export { usePublicTerms } from "./api";
export { clearFavoriteAttempt, observeFavoriteScope } from "./attempt";
export { favoriteOffer, useShopPrices } from "./overlay";

const CartEntry = lazy(() => import("./ui/BuyerEntry").then((m) => ({ default: m.CartFavorite })));
const ProfileEntry = lazy(() => import("./ui/BuyerEntry").then((m) => ({ default: m.FavoriteProfileLink })));
const ProductEntry = lazy(() => import("./ui/ProductFavorite").then((m) => ({ default: m.ProductFavorite })));

export function CartFavorite(props: ComponentProps<typeof CartEntry>) {
  return (
    <Suspense fallback={null}>
      <CartEntry {...props} />
    </Suspense>
  );
}
export function FavoriteProfileLink() {
  return (
    <Suspense fallback={null}>
      <ProfileEntry />
    </Suspense>
  );
}
export function ProductFavorite(props: ComponentProps<typeof ProductEntry>) {
  return (
    <Suspense fallback={null}>
      <ProductEntry {...props} />
    </Suspense>
  );
}

export const SellerEditor = lazy(() => import("./ui/SellerEditor").then((m) => ({ default: m.SellerEditor })));
export const SellerExample = lazy(() => import("./ui/SellerExample").then((m) => ({ default: m.SellerExample })));
export const FavoriteSettingsScreen = lazy(() =>
  import("./ui/SellerScreen").then((m) => ({ default: m.SellerScreen })),
);
