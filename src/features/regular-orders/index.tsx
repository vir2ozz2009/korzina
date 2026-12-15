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

export { ActiveOrders, Forecast } from "./ui/SellerReads";
