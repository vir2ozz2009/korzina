import { ChevronRight, Clock3, PackageCheck } from "lucide-react";
import { type KeyboardEvent, useEffect, useState } from "react";
import type { SellerPackingList } from "../../../../shared/contracts/workday";
import { formatInterval } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { WindowProducts } from "../../../../ui/PackingProducts";
import { countdown } from "./countdown";
import { orderCount } from "./workday-ui";

export function useVisibleClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = setInterval(update, 30000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return now;
}
export function PackingCarousel({
  data,
  pending,
  error,
  retry,
  onOpen,
}: {
  data?: SellerPackingList;
  pending: boolean;
  error: boolean;
  retry: () => void;
  onOpen: (windowId?: string, forcePast?: boolean) => void;
}) {
  const now = useVisibleClock();
  const windows = data?.windows ?? [];
  const status = (w: SellerPackingList["windows"][number]) =>
    w.passed
      ? "Время прошло"
      : !w.id
        ? "Без времени"
        : countdown(data?.day ?? "", w.id, data?.timeZone ?? "UTC", now) || formatInterval(w.id);
  function arrow(e: KeyboardEvent<HTMLFieldSetElement>) {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const cards = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-window-card]"));
    const index = cards.findIndex((el) => el.contains(document.activeElement));
    if (index < 0) return;
    const next = cards[Math.max(0, Math.min(cards.length - 1, index + (e.key === "ArrowRight" ? 1 : -1)))];
    e.preventDefault();
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }
  return (
    <section className="sh-packing-home" aria-label="Сборка сегодня">
      <div className="sh-packing-heading mx-0.5 mb-1.5 flex min-h-11 flex-nowrap items-center gap-2 max-[23.4375rem]:gap-1">
        <h2 className="sh-packing-title m-0 min-w-0 flex-1 whitespace-nowrap [&>button]:flex [&>button]:min-h-11 [&>button]:w-full [&>button]:items-center [&>button]:gap-0.5 [&>button]:text-left [&>button]:whitespace-nowrap [&_svg]:shrink-0 [&_svg]:text-muted-foreground max-[23.4375rem]:text-body-lg text-title-3">
          {data && windows.length ? (
            <button
              type="button"
              onClick={() => onOpen()}
              aria-label={`Сборка сегодня, ${orderCount(data.todayOrderCount)}`}
            >
              <span>
                Сборка сегодня <span className="text-muted-foreground">· {data.todayOrderCount}</span>
              </span>
              <ChevronRight size={18} />
            </button>
          ) : (
            "Сборка сегодня"
          )}
        </h2>
        {!!data?.past?.count && (
          <button
            type="button"
            className="sh-past-chip inline-flex h-11 min-h-11 shrink-0 items-center gap-1 bg-transparent p-0 whitespace-nowrap text-caption"
            onClick={() => onOpen(undefined, true)}
          >
            <span className="sh-past-chip-face inline-flex min-h-8 items-center gap-1 rounded-pill bg-status-danger px-2 text-status-danger-foreground max-[23.4375rem]:gap-0.75 max-[23.4375rem]:px-1.5">
              <Clock3 size={14} />
              Прошлые дни · {data.past.count}
            </span>
          </button>
        )}
      </div>
      {!data ? (
        <Card>
          {pending ? (
            <div
              role="status"
              aria-busy="true"
              className="sh-skeleton mt-3 h-11 rounded-md bg-input motion-safe:animate-pulse"
              aria-label="Загружаем сборку"
            />
          ) : (
            <div className="sh-local-state flex min-w-0 items-center justify-between gap-2 px-3 py-2 [&_p]:min-w-0 [&_p]:wrap-anywhere [&_.sh-skeleton]:m-0 [&_.sh-skeleton]:flex-1 [&_button]:px-2">
              <p className="text-caption" role="alert">
                Не удалось загрузить сборку
              </p>
              <Button variant="ghost" onClick={retry}>
                Повторить
              </Button>
            </div>
          )}
          <Button full variant="secondary" onClick={() => onOpen()}>
            Список сборки
          </Button>
        </Card>
      ) : (
        <>
          {error && (
            <div className="sh-local-state flex min-w-0 items-center justify-between gap-2 px-3 py-2 [&_p]:min-w-0 [&_p]:wrap-anywhere [&_.sh-skeleton]:m-0 [&_.sh-skeleton]:flex-1 [&_button]:px-2">
              <p role="alert" className="text-caption">
                Не удалось загрузить сборку
              </p>
              <Button variant="ghost" onClick={retry}>
                Повторить
              </Button>
            </div>
          )}
          {!windows.length ? (
            <Button full variant="secondary" icon={<PackageCheck size={20} />} onClick={() => onOpen()}>
              Список сборки
            </Button>
          ) : (
            <fieldset
              aria-label="Окна сборки"
              className={`sh-packing-track flex min-w-0 w-full items-start gap-2 overflow-x-auto overscroll-x-contain snap-x snap-mandatory pb-0.5 [scrollbar-width:none] [&.is-single>.sh-window-card]:basis-full ${windows.length === 1 ? "is-single" : ""}`}
              onKeyDown={arrow}
            >
              {windows.map((w, i) => (
                <Card
                  key={w.id}
                  className="sh-window-card flex min-w-0 basis-[calc(100%_-_3.25rem)] shrink-0 snap-start flex-col gap-2 self-start p-3! [&>*]:my-0! [&>button]:mt-0! max-[23.4375rem]:p-3.5!"
                  role="group"
                  tabIndex={0}
                  data-window-card
                  aria-label={`Сборка, ${data.day}, ${w.id || "Без времени"}, ${orderCount(w.count)}, ${status(w)}`}
                  onFocus={(e) =>
                    e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" })
                  }
                >
                  <div className="sh-window-top [&_h3]:wrap-anywhere">
                    <h3
                      className={`text-title-2 ${w.passed ? "text-status-danger-foreground" : i === windows.findIndex((v) => !v.passed) ? "text-status-warning-foreground" : ""}`}
                    >
                      {status(w)}
                    </h3>
                  </div>
                  <div>
                    <p className="text-body-lg">
                      {w.id ? `${w.passed ? "Сегодня " : ""}${formatInterval(w.id)}` : "Время не выбрано"}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {orderCount(w.count)}
                      {w.passed ? ` не ${w.count === 1 ? "собран" : "собраны"}` : ""}
                    </p>
                  </div>
                  <WindowProducts rows={w.rows} />
                  <Button
                    full
                    variant={i === 0 ? "primary" : "soft"}
                    className={i > 0 ? "sh-soft-button text-primary-strong!" : ""}
                    icon={<PackageCheck size={18} />}
                    onClick={() => onOpen(w.id)}
                  >
                    Собрать
                  </Button>
                </Card>
              ))}
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}
