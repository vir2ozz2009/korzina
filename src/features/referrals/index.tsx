import { type ComponentProps, lazy, Suspense } from "react";

export { clearReferralAttempts } from "./session";

const ProfileEntry = lazy(() => import("./ui/Entries").then((m) => ({ default: m.ReferralProfileLink })));

const CartEntry = lazy(() => import("./ui/CartReferral").then((m) => ({ default: m.CartReferral })));
export function ReferralProfileLink() {
  return (
    <Suspense fallback={null}>
      <ProfileEntry />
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

export { programResult, saveProgram } from "./api";
export { SellerHistory } from "./ui/SellerHistory";
