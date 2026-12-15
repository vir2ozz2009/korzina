import { ChevronRight, Pause, Share } from "lucide-react";
import type { RefObject } from "react";
import { openCabinetStorefront } from "../../../../app/cabinet-storefront";
import { shopDateTime } from "../../../../shared/datetime";
import { sellerShowcase } from "../../../../shared/showcase";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconButton } from "../../../../ui/IconButton";
import { StatusPill } from "../../../../ui/StatusPill";
import { ShareLinkField } from "../ShareLinkField";
import type { ReceivingPauseState } from "../settings/PauseCard";
import { useShareLink } from "../useShareLink";
import type { HomeShop } from "./home-types";
export function HomeStore({
  shop,
  receiving,
  receipt,
}: {
  shop: HomeShop;
  receiving: ReceivingPauseState;
  receipt: RefObject<HTMLDivElement | null>;
}) {
  const active = shop.status !== "draft",
    store = shop.slug,
    state = active ? receiving.data : undefined;
  const { share, manualUrl } = useShareLink();
  const paused = state?.methods.filter((m) => m.pause) ?? [];
  const topResume = !!state && !receiving.query.isError && state.canWrite && !state.adminPaused && paused.length > 0;
  const methodName = (m: string) => (m === "delivery" ? "Доставка" : "Самовывоз");
  const pauseLabel =
    paused.length > 1
      ? "Пауза"
      : paused[0]
        ? `${methodName(paused[0].method)} на паузе${paused[0].pause?.until ? ` до ${shopDateTime(paused[0].pause.until, state?.timeZone || "UTC").time}` : ""}`
        : "";
  const status = !active
    ? "Черновик"
    : state?.adminPaused
      ? "Остановлено администратором"
      : paused.length
        ? pauseLabel
        : shop.status === "paused"
          ? "Пауза"
          : "Открыт";
  const warning = active && (state?.adminPaused || paused.length > 0 || shop.status === "paused");

  return (
    <Card
      className={`sh-store px-3 py-2 sh-store-v13 flex flex-col gap-2 [&>*]:my-0! ${warning ? "is-warning bg-status-warning! [&_.sh-url]:text-status-warning-foreground [&_.sh-logo]:bg-card" : ""}`}
    >
      <div className="sh-store-main flex items-center gap-2.5">
        <span
          className="sh-logo flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-soft text-title-2 text-primary"
          aria-hidden="true"
        >
          {shop.name[0]}
        </span>
        <div className="sh-store-copy flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="sh-store-title flex flex-wrap items-center gap-x-2 gap-y-1 [&_h2]:max-w-full [&_h2]:whitespace-normal [&_h2]:wrap-anywhere max-[23.4375rem]:[&_h2]:text-title-3">
            <h2 className="text-title-2" title={shop.name}>
              {shop.name}
            </h2>
            {!topResume && (
              <StatusPill tone={!active ? "neutral" : warning ? "warning" : "success"}>{status}</StatusPill>
            )}
          </div>
          <button
            type="button"
            className="sh-url flex min-h-11 max-w-full items-center gap-0.5 overflow-hidden text-left text-ellipsis whitespace-normal text-primary-strong wrap-anywhere [&_svg]:shrink-0 text-caption"
            title={shop.storefrontUrl}
            aria-label={sellerShowcase ? "Учебная витрина" : `Открыть витрину как покупатель: ${shop.storefrontUrl}`}
            onClick={() => openCabinetStorefront(store)}
          >
            {sellerShowcase ? "Учебная витрина" : shop.storefrontUrl.replace(/^https?:\/\//u, "")}
            <ChevronRight size={14} />
          </button>
          {!active && <p className="text-small text-muted-foreground">Витрина пока закрыта</p>}
        </div>
        <IconButton
          aria-label="Поделиться ссылкой на витрину"
          className="sh-share-button bg-secondary"
          onClick={() => void share(shop.storefrontUrl)}
        >
          <Share size={20} />
        </IconButton>
      </div>
      {topResume && (
        <div className="sh-top-pause flex min-h-11 items-center justify-between gap-2 rounded-md bg-card px-2 py-0 [&>p]:flex [&>p]:min-w-0 [&>p]:items-center [&>p]:gap-1.5 [&>p]:text-status-warning-foreground [&_svg]:shrink-0 [&_button]:px-3.5 max-[23.4375rem]:flex-wrap">
          <p className="text-caption">
            <Pause size={16} />
            {pauseLabel}
          </p>
          <Button
            variant="inverse"
            disabled={receiving.save.isPending}
            onClick={() => {
              if (paused.length === 1) receiving.resume(paused[0].method);
              else {
                receipt.current?.scrollIntoView({
                  block: "start",
                  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                });
                receipt.current?.focus({ preventScroll: true });
              }
            }}
          >
            {paused.length > 1 ? "Открыть приём" : receiving.save.isPending ? "Сохраняем…" : "Возобновить"}
          </Button>
        </div>
      )}
      {manualUrl === shop.storefrontUrl && <ShareLinkField url={shop.storefrontUrl} />}
      {receiving.save.error && topResume && (
        <p className="sh-error text-small" role="alert">
          {receiving.save.error.message}
        </p>
      )}
    </Card>
  );
}
