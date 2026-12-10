import { useEffect, useState } from "react";
import { calendarDate, shopDateTime, shopDayStart } from "../../../shared/datetime";

export function useInboxDate(timeZone: string, buyer: boolean) {
  const [today, setToday] = useState(() => shopDateTime(Date.now(), timeZone).date);
  useEffect(() => {
    if (!buyer) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const now = Date.now();
      const day = shopDateTime(now, timeZone).date;
      setToday(day);
      timer = setTimeout(update, Math.max(1, shopDayStart(calendarDate(day, 1), timeZone) - now));
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [timeZone, buyer]);
  return today;
}
