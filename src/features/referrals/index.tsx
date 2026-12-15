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

export async function saveProgram(...args: Parameters<typeof import("./api").saveProgram>) {
  return (await import("./api")).saveProgram(...args);
}
export async function programResult(...args: Parameters<typeof import("./api").programResult>) {
  return (await import("./api")).programResult(...args);
}
export const SellerHistory = lazy(() => import("./ui/SellerHistory").then((m) => ({ default: m.SellerHistory })));
