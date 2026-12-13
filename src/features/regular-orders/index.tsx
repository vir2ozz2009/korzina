import { type ComponentProps, lazy, Suspense } from "react";

export { useRegular } from "./api";

const Cart = lazy(() => import("./ui/Buyer").then((m) => ({ default: m.RegularCart })));
export function RegularCart(props: ComponentProps<typeof Cart>) {
  return (
    <Suspense fallback={null}>
      <Cart {...props} />
    </Suspense>
  );
}

const Seller = lazy(() => import("./ui/SellerScreen").then((m) => ({ default: m.RegularSellerEntry })));
export function RegularSellerEntry(props: ComponentProps<typeof Seller>) {
  return (
    <Suspense fallback={null}>
      <Seller {...props} />
    </Suspense>
  );
}
