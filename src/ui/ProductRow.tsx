import { lazy, type ReactNode, Suspense } from "react";
import type { PriceProps } from "./Price";
import type { ProductImageValue } from "./product-image";
import { SkeletonBlock } from "./SkeletonBlock";
export interface ProductRowProps extends PriceProps {
  name: string;
  unit: string;
  image: ProductImageValue | null;
  quantity: number;
  max?: number;
  minQuantity?: number;
  variant?: "cart" | "order" | "change" | "seller";
  rating?: ReactNode;
  previous?: string;
  onChange?: (value: number) => void;
  onRemove?: () => void;
  onOpen?: () => void;
  priceReason?: string;
  note?: string;
  unavailable?: boolean;
  disabled?: boolean;
  removeDisabled?: boolean;
}

const Content = lazy(() => import("./ProductRowContent").then((m) => ({ default: m.ProductRowContent })));
export function ProductRow(props: ProductRowProps) {
  return (
    <Suspense fallback={<SkeletonBlock className="h-20" />}>
      <Content {...props} />
    </Suspense>
  );
}
