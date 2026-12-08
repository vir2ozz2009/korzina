import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { buyerStorefrontHeaders } from "../../../app/cabinet-storefront";
import type { StorefrontReceiving } from "../../../shared/contracts/receiving-time";
import { checkResponse } from "../../../shared/http-error";
import { Card } from "../../../ui/Card";

export function OrderingBanner() {
  const slug = bootstrap?.slug;
  const query = useQuery({
    queryKey: ["storefront-receiving", slug],
    enabled: !!bootstrap?.hasReceiving || !!bootstrap?.receiving,
    initialData: bootstrap?.receiving,
    refetchOnMount: false,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }): Promise<StorefrontReceiving> => {
      const url = new URL("/api/receiving/next", location.origin);
      if (slug) url.searchParams.set("shop", slug);
      const response = await fetch(url, { signal, headers: buyerStorefrontHeaders() });
      await checkResponse(response);
      return response.json();
    },
  });
  const { data, refetch } = query;
  useEffect(() => {
    if (!data?.refreshAt) return;
    const timer = window.setTimeout(
      () => {
        if (document.visibilityState === "visible") void refetch();
      },
      Math.max(data.refreshAt - Date.now(), 1000),
    );
    return () => window.clearTimeout(timer);
  }, [data?.refreshAt, refetch]);

  const banners = data?.banners ?? bootstrap?.orderBanners ?? [];
  if (!banners.length) return null;
  return (
    <>
      {!!banners.length && (
        <Card role="status" className="bg-status-warning text-status-warning-foreground">
          {banners.map(({ text }) => text).join(". ")}
        </Card>
      )}
    </>
  );
}
