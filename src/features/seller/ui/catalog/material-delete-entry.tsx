import { lazy } from "react";
import { loadSellerMaterials } from "../../../materials";
export const ProductMaterialDeleteStep = lazy(() =>
  loadSellerMaterials().then((m) => ({ default: m.ProductMaterialDeleteStep })),
);
