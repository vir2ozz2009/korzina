import { createContext, type RefObject } from "react";
// Sheets opened from a native modal must remain inside its active top layer.
export const OverlayPortalContext = createContext<RefObject<HTMLElement | null> | null>(null);
