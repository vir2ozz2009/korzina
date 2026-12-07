import type { ComponentProps } from "react";
import { lazy, Suspense } from "react";

const Product = lazy(() => import("./ui/ProductReviews").then((m) => ({ default: m.ProductReviews })));
const Order = lazy(() => import("./ui/OrderReview").then((m) => ({ default: m.OrderReview })));
export function ProductReviews(props: ComponentProps<typeof Product>) {
  return (
    <Suspense fallback={null}>
      <Product {...props} />
    </Suspense>
  );
}
export function OrderReview(props: ComponentProps<typeof Order>) {
  return (
    <Suspense fallback={null}>
      <Order {...props} />
    </Suspense>
  );
}
