import { createContext, type ReactNode, useContext } from "react";
// Shell-owned content stays inside the active modal's focus/accessibility scope.
export const ShowcaseBannerContext = createContext<{ banner: ReactNode; generation: string } | undefined>(undefined);
export function useShowcaseBanner() {
  return useContext(ShowcaseBannerContext)?.banner;
}

export function useShowcaseGeneration() {
  return useContext(ShowcaseBannerContext)?.generation;
}
