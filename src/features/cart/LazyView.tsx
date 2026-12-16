import { type ComponentProps, lazy, Suspense } from "react";

const View = lazy(() => import("./ui/CartView").then((module) => ({ default: module.CartView })));
export function CartView(props: ComponentProps<typeof View>) {
  return (
    <Suspense>
      <View {...props} />
    </Suspense>
  );
}
