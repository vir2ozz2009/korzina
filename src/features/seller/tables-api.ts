import { useQuery } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";
import type { api } from "../../shared/api";
import type { TableApply, TablePreview } from "../../shared/contracts/seller-tables";
import { checkResponse } from "../../shared/http-error";
import { sellerSessionEpoch, sellerSessionHeaders } from "./api";

function url(store: string, path: string, query: Record<string, string> = {}) {
  return `/api/seller/tables/${path}?${new URLSearchParams({ store, ...query })}`;
}
async function request(store: string, path: string, init: RequestInit = {}) {
  const response = await fetch(url(store, path), { ...init, headers: { ...sellerSessionHeaders(), ...init.headers } });
  await checkResponse(response);
  return response;
}
export async function tablePreview(store: string, file: File, signal: AbortSignal) {
  if (!/\.xlsx$/iu.test(file.name)) throw new Error("Выберите файл Excel (.xlsx)");
  if (file.size > 10 * 1024 * 1024) throw new Error("Файл больше 10 МБ");
  return (await request(store, "preview", { method: "POST", body: file, signal })).json<TablePreview>();
}
export async function tableResult(store: string, id: string, signal?: AbortSignal) {
  return (await request(store, `previews/${encodeURIComponent(id)}`, { signal })).json<TablePreview>();
}
export async function tableApply(store: string, body: TableApply, key: string, signal: AbortSignal) {
  return (
    await request(store, "apply", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(body),
    })
  ).json<TablePreview>();
}
export async function downloadTable(
  store: string,
  kind: "products" | "orders",
  signal: AbortSignal,
  period?: { from: string; to: string },
) {
  const epoch = sellerSessionEpoch();
  const response = await fetch(url(store, kind, period), { signal, headers: sellerSessionHeaders() });
  await checkResponse(response);
  if (response.headers.get("content-type")?.includes("application/json"))
    return (await response.json()) as { message: string };
  const blob = await response.blob();
  if (signal.aborted || epoch !== sellerSessionEpoch()) return;
  const href = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = href;
  link.download = `${kind}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function useTablesAccess(store: string) {
  return useQuery({
    queryKey: ["seller-tables", store, "access", sellerSessionEpoch()],
    refetchOnWindowFocus: "always",
    retry: false,
    queryFn: async ({ signal }) =>
      (await request(store, "access", { signal })).json<
        InferResponseType<typeof api.api.seller.tables.access.$get, 200>
      >(),
  });
}
