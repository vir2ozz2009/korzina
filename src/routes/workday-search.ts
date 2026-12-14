import { day, search } from "./seller-route-search";
export const workdayBack = (input: unknown) =>
  typeof input === "string" &&
  /^\/seller(?:\/(?:orders|statistics|workday\/(?:packing|calendar)))?(?:\?|$)/u.test(input)
    ? input
    : undefined;
type WorkdaySearch = ReturnType<typeof search> & {
  day?: string;
  month?: string;
  view?: "day" | "time" | "orders" | "products";
  total?: "open";
  past?: "show" | "hide";
  window?: string;
  purpose?: "packing" | "orders";
  back?: string;
};
export const workdaySearch = (input: Record<string, unknown>): WorkdaySearch => ({
  ...search(input),
  day: day(input.day),
  past: input.past === "show" || input.past === "hide" ? input.past : undefined,
  month: typeof input.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/u.test(input.month) ? input.month : undefined,
  view: ["time", "day", "orders", "products"].includes(String(input.view))
    ? (input.view as WorkdaySearch["view"])
    : undefined,
  total: input.total === "open" ? "open" : undefined,
  window: typeof input.window === "string" && input.window.length <= 120 ? input.window : undefined,
  purpose: input.purpose === "packing" || input.purpose === "orders" ? input.purpose : undefined,
  back: workdayBack(input.back),
});
