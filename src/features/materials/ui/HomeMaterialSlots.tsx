import { useEffect } from "react";
import { ErrorState } from "../../../ui/AsyncErrorState";
import { useHomeMaterials } from "../api";
import type { HomeMaterialSlotsValue } from "../buyer-entry";
import { BannerRail, CollectionRail } from "./HomeMaterials";
export function HomeMaterialSlots({ onChange }: { onChange: (slots: HomeMaterialSlotsValue) => void }) {
  const query = useHomeMaterials();
  const { data, error, isError, refetch } = query;
  useEffect(() => {
    if (!data && !isError) return;
    onChange({
      available: !!data?.banners.length || !!data?.collections.length || isError,
      banners: data ? (
        <BannerRail items={data.banners} serverNow={data.serverNow} receivedAt={data.receivedAt} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : undefined,
      collections: data && <CollectionRail items={data.collections} />,
    });
  }, [data, error, isError, refetch, onChange]);
  return null;
}
