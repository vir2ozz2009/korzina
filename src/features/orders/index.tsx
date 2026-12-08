import { type ComponentProps, lazy, Suspense } from "react";

export { orderKeys, useActiveOrders, useBuyerOrder } from "./api";
export { ActiveOrders } from "./ui/active-orders";
export { CancelOrderSheet } from "./ui/CancelOrderSheet";

// Lazy: the index is on the first screen, the repeat sheet is not.
const Repeat = lazy(() => import("./ui/RepeatSheet").then((m) => ({ default: m.RepeatSheet })));
export function RepeatSheet(props: ComponentProps<typeof Repeat>) {
  return (
    <Suspense fallback={null}>
      <Repeat {...props} />
    </Suspense>
  );
}
