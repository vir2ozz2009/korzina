import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Material } from "../../../shared/contracts/materials";
import { BannerCard } from "../../../ui/BannerCard";
import { CollectionCard } from "../../../ui/CollectionCard";
import { HomeSectionHeader } from "../../../ui/HomeSectionHeader";
import { bannerRail, collectionRail } from "../../../ui/material-classes";
import { SectionHeader } from "../../../ui/SectionHeader";
import { useFittingRail } from "../../../ui/useFittingRail";
import { visual } from "../model";

export function BannerRail({
  items,
  onOpen,
  serverNow,
  receivedAt,
}: {
  items: Material[];
  onOpen?: (m: Material) => void;
  serverNow: number;
  receivedAt: number;
}) {
  const navigate = useNavigate();
  const [elapsed, setElapsed] = useState(0);
  const now = serverNow + elapsed;
  useEffect(() => {
    const next = Math.min(...items.flatMap((m) => (m.expiresAt && m.expiresAt > now ? [m.expiresAt] : [])));
    const timer = Number.isFinite(next)
      ? setTimeout(() => setElapsed(performance.now() - receivedAt), Math.min(2_147_483_647, Math.max(1, next - now)))
      : undefined;
    const wake = () => setElapsed(performance.now() - receivedAt);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [items, now, receivedAt]);
  const rows = items.filter((m) => onOpen || (!m.expired && (m.expiresAt === null || m.expiresAt > now)));
  if (!rows.length) return null;
  return (
    <div className={bannerRail} data-single={rows.length === 1}>
      {rows.map((m) => (
        <BannerCard
          key={m.id}
          material={visual(m)}
          onOpen={() =>
            onOpen
              ? onOpen(m)
              : void navigate({
                  href:
                    m.action === "collection"
                      ? `/collections/${encodeURIComponent(m.targetId ?? "")}`
                      : `/p/${encodeURIComponent(m.targetId ?? "")}`,
                })
          }
        />
      ))}
    </div>
  );
}
export function CollectionRail({ items, onOpen }: { items: Material[]; onOpen?: (m: Material) => void }) {
  const navigate = useNavigate();
  const rail = useFittingRail(items.length);
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      {onOpen ? <SectionHeader title="Подборки" /> : <HomeSectionHeader title="Подборки" href="/collections" />}
      <div
        {...rail}
        data-scroll-restoration-id="home-collections"
        className={`${collectionRail} ${onOpen ? "" : "home-fitting-rail"}`}
      >
        {items.map((m) => (
          <CollectionCard
            key={m.id}
            material={visual(m)}
            onOpen={() => (onOpen ? onOpen(m) : void navigate({ to: "/collections/$id", params: { id: m.id } }))}
          />
        ))}
      </div>
    </section>
  );
}
