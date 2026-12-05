import { lazy, type ReactNode } from "react";
export type HomeMaterialSlotsValue = { available: boolean; banners?: ReactNode; collections?: ReactNode };
export const HomeMaterialSlots = lazy(() =>
  import("./ui/HomeMaterialSlots").then((m) => ({ default: m.HomeMaterialSlots })),
);
