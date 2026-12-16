import { type ComponentProps, lazy, Suspense } from "react";

const Line = lazy(() => import("./ui/OfferCartLine").then((module) => ({ default: module.OfferCartLine })));
export function OfferCartLine(props: ComponentProps<typeof Line>) {
  return (
    <Suspense>
      <Line {...props} />
    </Suspense>
  );
}
