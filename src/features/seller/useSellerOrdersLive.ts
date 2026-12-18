import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { HttpError } from "../../shared/http-error";
import { useCabinet } from "./api";
import { browserAlert } from "./browser-notifications";
import { sellerHttp } from "./http";
import { sellerMoneyRefresh } from "./money-api";
import { invalidateSellerOrders, sellerOrdersSocket } from "./orders-api";

type OrderUpdate = { topic: "orders"; cursor: number; id?: number };
type Update = (OrderUpdate | { topic: "sales" | "offers" | "applications" | "catalog" }) & {
  notificationCount?: number;
  notification?: { id: string; kind: string; number: number };
};

export function SellerOrderUpdates() {
  const store = useRouterState({ select: (state) => state.location.search.store });
  const cabinet = useCabinet(store);
  const current = cabinet.isError ? undefined : cabinet.data?.current;
  const orders = current?.permissions?.includes("orders") ?? false;
  const payments = current?.permissions?.includes("payments") ?? false;
  useSellerOrdersLive(
    orders || payments || current?.permissions.includes("chat") || current?.permissions.includes("products")
      ? (current?.slug ?? "")
      : "",
    cabinet.data?.telegramId,
    orders,
    payments,
    current?.name ?? "Магазин",
  );
  return null;
}

function useSellerOrdersLive(
  store: string,
  account: string | undefined,
  orders: boolean,
  payments: boolean,
  shop: string,
) {
  const client = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    if (!store || !account) return;
    const name = `korzina:orders:${store}:${account}`;
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(name) : undefined;
    let session: AbortController | undefined;
    let socket: WebSocket | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    const sales = { queryKey: ["seller-sales", store] };
    const money = { queryKey: ["seller-money", store] };
    const refresh = (data?: OrderUpdate) => {
      if (payments) {
        void client.invalidateQueries(sales);
        void client.invalidateQueries(sellerMoneyRefresh(store));
      }
      void client.invalidateQueries({ queryKey: ["seller-regular", store] });
      void client.invalidateQueries({ queryKey: ["seller-regular-orders", store] });
      void client.invalidateQueries({ queryKey: ["seller-regular-forecast", store] });
      void client.invalidateQueries({ queryKey: ["seller-catalog", store] });
      void client.invalidateQueries({ queryKey: ["seller-applications", store] });
      if (!orders) return;
      void invalidateSellerOrders(client, store, data?.id, data?.cursor);
      void client.invalidateQueries({
        queryKey: ["seller-chat", store],
        predicate: ({ queryKey }) => queryKey[2] !== "history" || data?.id === undefined || queryKey[3] === data.id,
      });
    };
    const refreshAccess = () => {
      if (payments) {
        void client.resetQueries(sales);
        void client.resetQueries(money);
      }
      void client.resetQueries({ queryKey: ["seller-tables", store] });
      void client.invalidateQueries({ queryKey: ["seller", "cabinet"] });
    };
    const scope = new AbortController();
    const seen = new Set<string>();
    const previousTitle = document.title;
    let lastCount: number | undefined;
    const title = (data: Update) => {
      if (typeof data.notificationCount === "number") {
        lastCount = data.notificationCount;
        document.title = `${data.notificationCount ? `(${data.notificationCount}) ` : ""}Заказы · ${shop}`;
      }
    };
    const unsubscribe = router.subscribe("onResolved", () => {
      if (lastCount !== undefined) title({ topic: "sales", notificationCount: lastCount });
    });
    async function reconcile() {
      const before = lastCount;
      try {
        const url = new URL("/api/seller/orders/badge", location.origin);
        url.searchParams.set("store", store);
        const result = (await (await sellerHttp(url, { signal: scope.signal })).json()) as {
          notificationCount?: number;
        };
        if (!scope.signal.aborted && lastCount === before) {
          const update = { topic: "sales", notificationCount: result.notificationCount } as const;
          title(update);
          channel?.postMessage(update);
        }
      } catch {
        /* Keep the last confirmed count until the connection recovers. */
      }
    }
    const receive = (data: Update, broadcast: boolean) => {
      if (scope.signal.aborted) return;
      title(data);
      if (broadcast && data.notification && !seen.has(data.notification.id)) {
        seen.add(data.notification.id);
        let fresh = true;
        try {
          const key = `${name}:seen`;
          const recent = JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
          fresh = !recent.includes(data.notification.id);
          if (fresh) localStorage.setItem(key, JSON.stringify([...recent.slice(-199), data.notification.id]));
        } catch {
          /* In-memory deduplication remains available. */
        }
        if (fresh) browserAlert(store, account, shop, data.notification);
      }
      if (data?.topic === "orders" && Number.isSafeInteger(data.cursor)) refresh(data);
      else if (data?.topic === "sales" && payments) void client.invalidateQueries(sales);
      else if (data?.topic === "offers" || data?.topic === "applications" || data?.topic === "catalog") {
        void client.invalidateQueries({ queryKey: ["seller-applications", store] });
        void client.invalidateQueries({ queryKey: ["seller-chat", store] });
        void client.invalidateQueries({ queryKey: ["seller-catalog", store] });
        void client.invalidateQueries({ queryKey: ["seller-orders", store, "workday"] });
        if (data.topic === "offers") void client.invalidateQueries({ queryKey: ["seller-personal-offers", store] });
        if (data.topic === "catalog") void client.invalidateQueries({ queryKey: ["seller-orders", store] });
      } else return;
      if (broadcast) channel?.postMessage(data);
    };
    channel?.addEventListener("message", (event: MessageEvent<Update | "refresh" | "access">) => {
      if (event.data === "access") refreshAccess();
      else {
        if (event.data !== "refresh") title(event.data);
        if (document.visibilityState !== "visible") return;
        if (event.data === "refresh") refresh();
        else receive(event.data, false);
      }
    });

    const startPolling = () => {
      if (!poll && document.visibilityState === "visible")
        poll = setInterval(() => {
          refresh();
          channel?.postMessage("refresh");
        }, 60_000);
    };
    async function lead(signal: AbortSignal) {
      try {
        const connection = await sellerOrdersSocket(store, signal);
        if (signal.aborted) {
          connection.close();
          return;
        }
        socket = connection;
        await new Promise<void>((finish) => {
          const untilOpen = setTimeout(() => connection.close(), 8_000);
          connection.addEventListener("open", () => clearTimeout(untilOpen), { once: true });
          connection.addEventListener("message", (event) => {
            if (signal.aborted) return;
            try {
              receive(JSON.parse(event.data), true);
            } catch {
              /* Ignore messages other than order signals. */
            }
          });
          connection.addEventListener(
            "close",
            (event) => {
              clearTimeout(untilOpen);
              if (event.code === 1008 && !signal.aborted) {
                refreshAccess();
                channel?.postMessage("access");
              }
              finish();
            },
            { once: true },
          );
        });
      } catch (error) {
        if (!signal.aborted && error instanceof HttpError && (error.status === 401 || error.status === 403)) {
          refreshAccess();
          channel?.postMessage("access");
          return;
        }
        // A failed connection uses a visible-only fallback.
      }
      if (!signal.aborted) {
        startPolling();
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 3000);
          signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
        if (!signal.aborted) await lead(signal);
      }
    }

    function stop() {
      session?.abort();
      session = undefined;
      socket?.close();
      socket = undefined;
      if (poll) clearInterval(poll);
      poll = undefined;
    }
    function visibility(event?: Event) {
      if (document.visibilityState === "visible") {
        if (event) refresh();
        void reconcile();
      }
      if (session) return;
      session = new AbortController();
      const { signal } = session;
      if (navigator.locks && channel) {
        void navigator.locks
          .request(name, { signal }, () => lead(signal))
          .catch(() => {
            if (!signal.aborted) startPolling();
          });
      } else void lead(signal);
    }
    document.addEventListener("visibilitychange", visibility);
    if (document.visibilityState !== "visible") void reconcile();
    visibility();
    return () => {
      unsubscribe();
      scope.abort();
      stop();
      channel?.close();
      document.removeEventListener("visibilitychange", visibility);
      document.title = previousTitle;
    };
  }, [account, client, orders, payments, store, shop, router]);
}
