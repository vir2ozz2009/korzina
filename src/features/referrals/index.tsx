import { type ComponentProps, lazy, Suspense } from "react";

export { clearReferralAttempts } from "./session";

const ProfileEntry = lazy(() => import("./ui/Entries").then((m) => ({ default: m.ReferralProfileLink })));
const SellerEntry = lazy(() => import("./ui/Entries").then((m) => ({ default: m.ReferralSellerLink })));
const CartEntry = lazy(() => import("./ui/CartReferral").then((m) => ({ default: m.CartReferral })));
export function ReferralProfileLink() {
  return (
    <Suspense fallback={null}>
      <ProfileEntry />
    </Suspense>
  );
}
export function ReferralSellerLink(props: ComponentProps<typeof SellerEntry>) {
  return (
    <Suspense fallback={null}>
      <SellerEntry {...props} />
    </Suspense>
  );
}
export function CartReferral(props: ComponentProps<typeof CartEntry>) {
  return (
    <Suspense fallback={null}>
      <CartEntry {...props} />
    </Suspense>
  );
}
