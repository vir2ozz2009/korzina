import { useLayoutEffect, useRef, useState } from "react";
import type { CatalogImage } from "../shared/contracts/catalog";
export type PackingProduct = {
  productId: string;
  variantId: string;
  name: string;
  variant: string;
  quantity: number;
  image?: CatalogImage | null;
};
export function ProductPhoto({ row, small = false }: { row: PackingProduct; small?: boolean }) {
  const [broken, setBroken] = useState<string>();
  return (
    <span
      className={`sh-product-photo inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-status-neutral text-status-neutral-foreground [&_img]:size-full [&_img]:object-cover ${small ? "is-small size-5.5! rounded-pill!" : ""}`}
      aria-hidden="true"
    >
      {row.image?.src && broken !== row.image.src ? (
        <img
          src={row.image?.src}
          srcSet={row.image?.srcSet}
          sizes={small ? "22px" : "44px"}
          alt=""
          onError={() => setBroken(row.image?.src)}
          loading="eager"
        />
      ) : (
        <span>{row.name[0]}</span>
      )}
    </span>
  );
}
export function WindowProducts({ rows }: { rows: PackingProduct[] }) {
  const [visible, setVisible] = useState(Math.min(2, rows.length));
  const holder = useRef<HTMLDivElement>(null),
    probes = useRef<(HTMLSpanElement | null)[]>([]),
    moreProbe = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const recalc = () => {
      if (!holder.current) return;
      const available = holder.current.clientWidth;
      const gap = 4;
      let best = Math.min(2, rows.length);
      for (let k = Math.min(2, rows.length); k <= Math.min(3, rows.length); k++) {
        const widths = probes.current.slice(0, k).reduce((v, el) => v + (el?.getBoundingClientRect().width || 0), 0);
        const reserve = rows.length > k ? (moreProbe.current?.getBoundingClientRect().width || 48) + gap : 0;
        if (widths + Math.max(0, k - 1) * gap + reserve <= available) best = k;
      }
      setVisible(best);
    };
    const observer = new ResizeObserver(recalc);
    if (holder.current) observer.observe(holder.current);
    recalc();
    document.fonts.ready.then(recalc);
    return () => observer.disconnect();
  }, [rows]);
  const hidden = rows.length - visible;
  return (
    <div
      className="sh-product-chips sh-window-products relative flex min-h-7 flex-nowrap items-center gap-1 overflow-hidden [&>.sh-product-chip:not(.sh-more-chip)]:flex-[0_1_auto] [&>.sh-product-chip]:min-w-0 [&>.sh-product-chip]:whitespace-nowrap [&>.sh-more-chip]:flex-none"
      ref={holder}
      data-visible-products={visible}
    >
      {rows.slice(0, visible).map((r) => (
        <span
          key={JSON.stringify([r.productId, r.variantId])}
          className="sh-product-chip inline-flex min-h-7 max-w-full items-center gap-1 rounded-pill bg-input py-0.5 pr-2 pl-0.75 [&>span:last-child]:min-w-0 [&>span:last-child]:wrap-anywhere [&:not(:has(.sh-product-photo))]:pl-2 text-caption"
          role="img"
          title={`${r.name}, ${r.variant} ×${r.quantity}`}
          aria-label={`${r.name}, ${r.variant}, несобранное количество ${r.quantity}`}
        >
          <ProductPhoto row={r} small />
          <span className="sh-chip-name min-w-0 flex-[0_1_auto] overflow-hidden text-ellipsis whitespace-nowrap wrap-normal">
            {r.name}
          </span>
          <span className="sh-chip-quantity flex-none overflow-visible text-clip whitespace-nowrap wrap-normal">
            ×{r.quantity}
          </span>
        </span>
      ))}
      {hidden > 0 && (
        <span className="sh-product-chip inline-flex min-h-7 max-w-full items-center gap-1 rounded-pill bg-input py-0.5 pr-2 pl-0.75 [&>span:last-child]:min-w-0 [&>span:last-child]:wrap-anywhere [&:not(:has(.sh-product-photo))]:pl-2 sh-more-chip text-caption">
          ещё {hidden}
        </span>
      )}
      <span
        className="sh-chip-probes pointer-events-none invisible fixed -left-[625rem] top-0 flex w-max gap-1 whitespace-nowrap [&>.sh-product-chip]:max-w-none [&>.sh-product-chip]:flex-none [&>.sh-product-chip]:whitespace-nowrap"
        aria-hidden
      >
        {rows.slice(0, 3).map((r, i) => (
          <span
            ref={(el) => {
              probes.current[i] = el;
            }}
            key={JSON.stringify([r.productId, r.variantId])}
            className="sh-product-chip inline-flex min-h-7 max-w-full items-center gap-1 rounded-pill bg-input py-0.5 pr-2 pl-0.75 [&>span:last-child]:min-w-0 [&>span:last-child]:wrap-anywhere [&:not(:has(.sh-product-photo))]:pl-2 text-caption"
          >
            <span className="sh-product-photo inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-status-neutral text-status-neutral-foreground [&_img]:size-full [&_img]:object-cover is-small size-5.5! rounded-pill!" />
            <span className="sh-chip-name min-w-0 flex-[0_1_auto] overflow-hidden text-ellipsis whitespace-nowrap wrap-normal">
              {r.name}
            </span>
            <span className="sh-chip-quantity flex-none overflow-visible text-clip whitespace-nowrap wrap-normal">
              ×{r.quantity}
            </span>
          </span>
        ))}
        <span
          ref={moreProbe}
          className="sh-product-chip inline-flex min-h-7 max-w-full items-center gap-1 rounded-pill bg-input py-0.5 pr-2 pl-0.75 [&>span:last-child]:min-w-0 [&>span:last-child]:wrap-anywhere [&:not(:has(.sh-product-photo))]:pl-2 text-caption"
        >
          ещё {rows.length}
        </span>
      </span>
    </div>
  );
}
