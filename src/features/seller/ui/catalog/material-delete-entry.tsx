import { lazy } from "react";
import { loadProductMaterialDeleteStep } from "../../../materials";
export const ProductMaterialDeleteStep = lazy(() =>
  loadProductMaterialDeleteStep().then((m) => ({ default: m.ProductMaterialDeleteStep })),
);
