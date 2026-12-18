import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { clearCustomerSources } from "../../app/shell/customer-navigation";
import { api } from "../../shared/api";
import { clearChatDrafts } from "../../shared/chat-drafts";
import { checkResponse } from "../../shared/http-error";
import { advanceSellerSessionEpoch, sellerSessionHeaders, setSellerSession } from "../../shared/seller-session";
import { commandHeaders, shopApi } from "../../shared/shop-api";
import { refuseShowcaseAction, sellerShowcase } from "../../shared/showcase";
import { clearFavoriteAttempt, observeFavoriteScope } from "../favorite-product";

import { sellerOrderRevisions, sellerOrderSearch } from "./order-search";

const cabinetKey = ["seller", "cabinet"] as const;

export { sellerSessionEpoch, sellerSessionHeaders } from "../../shared/seller-session";

function clearCashbackCommands() {
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("korzina:cashback-command:") || key.startsWith("korzina:material-command:"))
        sessionStorage.removeItem(key);
  } catch {
    /* Browser storage may be unavailable. */
  }
}

export function useCabinet(store?: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: [...cabinetKey, store],
    queryFn: async ({ signal }) => {
      const response = await api.api.seller.cabinet.$get(
        { query: { store } },
        { headers: sellerSessionHeaders(), init: { signal } },
      );
      await checkResponse(response);
      const data = await response.json();
      if (
        !sellerShowcase &&
        data.current &&
        !signal.aborted &&
        observeFavoriteScope("seller", `${data.current.slug}:${data.telegramId}`)
      )
        client.removeQueries({
          queryKey: ["seller-favorite"],
          predicate: (q) => q.queryKey[1] !== data.current?.slug || q.queryKey[2] !== data.telegramId,
        });
      return data;
    },
    retry: false,
  });
}

export function useEnterCabinet() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { initData: string; store?: string } | undefined) => {
      if (sellerShowcase) {
        refuseShowcaseAction();
        throw new Error("Недоступно в демонстрации");
      }
      const options = { headers: commandHeaders() };
      if (!input) {
        await checkResponse(await shopApi.api.profile.seller.$post({ json: {} }, options));
        return;
      }
      const embedded = window.self !== window.top;
      const response = await api.api.seller.cabinet.telegram.$post(
        { json: { ...input, ...(embedded && { bearer: true }) } },
        options,
      );
      await checkResponse(response);
      if (embedded) {
        const { token } = await response.json();
        if (!token) throw new Error("Не удалось открыть сессию кабинета");
        setSellerSession(token);
      }
    },
    onSuccess: async () => {
      advanceSellerSessionEpoch();
      (await import("./useTableImport")).clearTableImport();
      (await import("../../shared/broadcast-drafts")).clearBroadcastSession();
      clearCustomerSources();
      clearCashbackCommands();
      clearFavoriteAttempt("seller:");
      for (const root of [
        "seller-customers",
        "seller-personal-offers",
        "seller-cashback",
        "seller-referrals",
        "seller-cashback-example",
        "seller-favorite",
        "seller-tables",
        "seller-broadcasts",
        "broadcast-products",
      ]) {
        await client.cancelQueries({ queryKey: [root] });
        client.removeQueries({ queryKey: [root] });
      }
      for (const root of [
        "seller-orders",
        "seller-catalog",
        "seller-settings",
        "seller-chat",
        "seller-applications",
        "seller-sales",
      ]) {
        await client.cancelQueries({ queryKey: [root] });
        client.removeQueries({ queryKey: [root] });
      }
      await client.invalidateQueries({ queryKey: cabinetKey });
    },
  });
}

export function useSellerLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (sellerShowcase) {
        refuseShowcaseAction();
        throw new Error("Недоступно в демонстрации");
      }
      const response = await api.api.platform.auth.logout.$post(
        { json: {} },
        { headers: { ...commandHeaders(), ...sellerSessionHeaders() } },
      );
      await checkResponse(response);
    },
    onSuccess: async () => {
      advanceSellerSessionEpoch();
      (await import("./useTableImport")).clearTableImport();
      (await import("../../shared/broadcast-drafts")).clearBroadcastSession();
      clearCustomerSources();
      clearCashbackCommands();
      clearFavoriteAttempt("seller:");
      setSellerSession(undefined);
      sellerOrderSearch.clear();
      sellerOrderRevisions.clear();
      clearChatDrafts();
      for (const root of [
        "seller-cashback",
        "seller-cashback-example",
        "seller-favorite",
        "seller-tables",
        "seller-broadcasts",
        "broadcast-products",
      ]) {
        await client.cancelQueries({ queryKey: [root] });
        client.removeQueries({ queryKey: [root] });
      }
      await client.cancelQueries({ queryKey: ["chat-photo"] });
      client.removeQueries({ queryKey: ["chat-photo"] });
      await client.cancelQueries({ queryKey: ["seller-applications"] });
      client.removeQueries({ queryKey: ["seller-applications"] });
      await client.cancelQueries({ queryKey: ["seller-chat"] });
      client.removeQueries({ queryKey: ["seller-chat"] });
      client.removeQueries({ queryKey: ["chat-photo"] });
      await client.cancelQueries({ queryKey: cabinetKey });
      client.removeQueries({ queryKey: cabinetKey });
      await client.cancelQueries({ queryKey: ["seller-promotions"] });
      client.removeQueries({ queryKey: ["seller-promotions"] });
      await client.cancelQueries({ queryKey: ["seller-personal-offers"] });
      client.removeQueries({ queryKey: ["seller-personal-offers"] });
      await client.cancelQueries({ queryKey: ["seller-customers"] });
      client.removeQueries({ queryKey: ["seller-customers"] });
      await client.cancelQueries({ queryKey: ["seller-sales"] });
      client.removeQueries({ queryKey: ["seller-sales"] });
      await client.cancelQueries({ queryKey: ["seller-orders"] });
      client.removeQueries({ queryKey: ["seller-orders"] });
      await client.cancelQueries({ queryKey: ["seller-catalog"] });
      client.removeQueries({ queryKey: ["seller-catalog"] });
      client.removeQueries({ queryKey: ["seller-settings"] });
      await client.cancelQueries({ queryKey: ["seller", "team"] });
      client.removeQueries({ queryKey: ["seller", "team"] });
    },
  });
}
