import { useEffect, useRef } from "react";
import { useToast } from "../../../app/shell/ToastProvider";
import type { OrderStage } from "../../../shared/contracts/buyer-order";
export function useOrderNotifications(
  number: number,
  stage: OrderStage | undefined,
  notificationAction: string | undefined,
) {
  const toast = useToast();
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const receive = (event: Event) => {
      const signal = (
        event as CustomEvent<{ id: number; cursor: number; notification: string; notificationId?: string }>
      ).detail;
      if (
        document.visibilityState !== "visible" ||
        signal.id !== number ||
        seen.current.has(signal.notificationId ?? `${signal.id}:${signal.cursor}`)
      )
        return;
      seen.current.add(signal.notificationId ?? `${signal.id}:${signal.cursor}`);
      toast(signal.notification.split("\n")[0]);
    };
    window.addEventListener("korzina:buyer-notification", receive);
    return () => window.removeEventListener("korzina:buyer-notification", receive);
  }, [number, toast]);
  useEffect(() => {
    if (notificationAction === "review" && stage === "completed")
      document.getElementById("order-items")?.scrollIntoView({ block: "start" });
  }, [notificationAction, stage]);
}
