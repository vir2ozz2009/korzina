import { type ComponentProps, lazy, Suspense } from "react";

export { useRegular, useRegularSeller, useSaveRegular } from "./api";

const Cart = lazy(() => import("./ui/Buyer").then((m) => ({ default: m.RegularCart })));
export function RegularCart(props: ComponentProps<typeof Cart>) {
  return (
    <Suspense fallback={null}>
      <Cart {...props} />
    </Suspense>
  );
}

export const ActiveOrders = lazy(() => import("./ui/SellerReads").then((m) => ({ default: m.ActiveOrders })));
export const Forecast = lazy(() => import("./ui/SellerReads").then((m) => ({ default: m.Forecast })));
