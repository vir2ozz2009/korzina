import { useQuery } from "@tanstack/react-query";
import { buyerStorefrontOpen } from "../../app/bootstrap";
import { checkResponse } from "../../shared/http-error";
import { shopApi, shopKey } from "../../shared/shop-api";
export function useHomeMaterials() {
  return useQuery({
    queryKey: ["shop", shopKey, "materials-home"],
    enabled: buyerStorefrontOpen,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const res = await shopApi.api.materials.home.$get({}, { init: { signal } });
      await checkResponse(res);
      return { ...(await res.json()), receivedAt: performance.now() };
    },
  });
}
