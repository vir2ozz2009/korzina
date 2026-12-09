import type { WorkdayFocus } from "../../../../shared/contracts/workday";
import type { useCabinet } from "../../api";
export type HomeShop = NonNullable<NonNullable<ReturnType<typeof useCabinet>["data"]>["current"]>;
export type OpenHomeOrders = (day?: string, focus?: WorkdayFocus) => void;
export type HomeGo = (action: () => void) => void;
