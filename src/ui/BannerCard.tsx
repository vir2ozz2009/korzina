import { ChevronRight, ImageOff } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { bannerStyle, bottomShadeStyle, pictureGeometry, shadeFor } from "../shared/material-art";
import type { BannerView, MaterialVisual as Material } from "./material";
import { useMaterialProfile } from "./useMaterialProfile";
export const bannerViewOf = (m: Material): BannerView => m.bannerView || (m.photoOrigin === "upload" ? "full" : "side");
const bannerLabel = (m: Material) => (bannerViewOf(m) === "image" ? "Баннер без текста" : m.title || "Новый баннер");
export function BannerCard({
  material: m,
  onOpen,
  onFitChange,
  decoration = false,
}: {
  material: Material;
  onOpen?: () => void;
  onFitChange?: (fits: boolean) => void;
  decoration?: boolean;
}) {
  const host = useRef<HTMLElement | null>(null),
    copy = useRef<HTMLSpanElement | null>(null),
    title = useRef<HTMLSpanElement | null>(null),
    body = useRef<HTMLSpanElement | null>(null);
  const [size, setSize] = useState({
    width: 311,
    copy: 64,
    title: 23,
    body: 18,
  });
  const [failed, setFailed] = useState("");
  const view = bannerViewOf(m),
    hasPhoto = !!m.photo && failed !== m.photo,
    p = useMaterialProfile(m.photo, m.photoProfile),
    effective = hasPhoto ? view : "plain";
  useLayoutEffect(() => {
    const measure = () => {
      const width = host.current?.clientWidth || 311;
      const h = copy.current?.getBoundingClientRect().height || 0,
        t = title.current?.getBoundingClientRect().height || 0,
        b = body.current?.getBoundingClientRect().height || 0;
      setSize((old) =>
        old.width === width && old.copy === h && old.title === t && old.body === b
          ? old
          : {
              width,
              copy: h,
              title: t,
              body: b,
            },
      );
    };
    const observer = new ResizeObserver(measure);
    if (host.current) observer.observe(host.current);
    if (copy.current) observer.observe(copy.current);
    measure();
    let live = true;
    document.fonts.ready.then(() => live && measure());
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);
  const fits =
    view === "image" || (size.copy <= 136 && (effective !== "full" || (size.title <= 47 && size.body <= 55)));
  useLayoutEffect(() => {
    onFitChange?.(fits);
  }, [fits, onFitChange]);
  const geometry = pictureGeometry(size.width, 160, p, m.crop);
  const sideScale = Math.min((size.width * 0.52) / p.width, 160 / p.height);
  const sideWidth = p.width * sideScale,
    sideHeight = p.height * sideScale;
  const shade = effective === "full" ? shadeFor(p, size.width, 160, m.crop, size.copy) : 0;
  const plateau = Math.min(120, size.copy + 16),
    fade = Math.min(148, size.copy + 40);
  const linked = m.action !== "none";
  const style = bannerStyle(effective === "side", p);
  const children = (
    <>
      {hasPhoto && (
        <span className={`banner-art absolute inset-0 overflow-hidden ${effective === "side" ? "left-[48%]" : ""}`}>
          {effective === "side" ? (
            <span
              className="absolute right-0 overflow-hidden"
              style={{
                width: sideWidth,
                height: sideHeight,
                top: (160 - sideHeight) / 2,
                maskImage: "linear-gradient(to right,transparent,black 28px)",
              }}
            >
              <img
                className="h-full w-full max-h-none max-w-none object-contain"
                src={m.photo}
                alt=""
                onError={() => setFailed(m.photo)}
              />
            </span>
          ) : (
            <img
              className="absolute max-h-none max-w-none object-fill"
              src={m.photo}
              alt=""
              onError={() => setFailed(m.photo)}
              style={{
                width: geometry.width,
                height: geometry.height,
                left: geometry.left,
                top: geometry.top,
              }}
            />
          )}
        </span>
      )}
      {effective === "full" && (
        <span
          className="banner3-shade pointer-events-none absolute inset-0"
          style={bottomShadeStyle(shade, plateau, fade)}
        />
      )}
      {view !== "image" && (
        <span
          ref={copy}
          className={`material-copy absolute right-3 bottom-3 left-3 flex flex-col gap-1 whitespace-pre-wrap font-normal [overflow-wrap:anywhere] ${effective === "side" ? "right-auto w-[calc(52%_-_1.5rem)]" : ""} ${effective === "full" ? "text-primary-foreground [text-shadow:var(--material-banner-shadow)]" : ""}`}
        >
          <span ref={title} className={`text-title-3 ${effective === "full" ? "font-bold" : ""}`}>
            {m.title || "Заголовок баннера"}
          </span>
          {m.text && (
            <span ref={body} className="text-material-banner">
              {m.text}
            </span>
          )}
        </span>
      )}
      {!hasPhoto && view === "image" && (
        <ImageOff
          className="banner-no-photo absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-subtle-foreground"
          size={28}
        />
      )}
      {linked && (
        <span
          className="material-arrow absolute top-2.5 right-2.5 z-2 grid size-[1.625rem] place-items-center rounded-pill bg-card text-foreground shadow-float"
          aria-hidden
        >
          <ChevronRight size={18} />
        </span>
      )}
    </>
  );
  const className = `banner-card banner3 banner3-${effective} relative isolate block h-40 w-full shrink-0 snap-start overflow-hidden rounded-xl bg-background text-left ${hasPhoto ? "has-photo border-0 text-primary-foreground" : "border border-border text-foreground"}`;
  return linked && onOpen && !decoration ? (
    <button
      ref={(node) => {
        host.current = node;
      }}
      type="button"
      className={className}
      style={style}
      onClick={onOpen}
      aria-label={bannerLabel(m)}
    >
      {children}
    </button>
  ) : (
    <article
      ref={(node) => {
        host.current = node;
      }}
      className={className}
      style={style}
      aria-label={bannerLabel(m)}
    >
      {children}
    </article>
  );
}
