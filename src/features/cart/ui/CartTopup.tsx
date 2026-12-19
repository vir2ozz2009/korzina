import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Cart, CartLine } from "../../../shared/contracts/cart";
import type { TopupGoal, TopupTile } from "../../../shared/contracts/cart-topup";
import { proportionMinor } from "../../../shared/money";
import { AnchoredPopover } from "../../../ui/AnchoredPopover";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { SkeletonBlock } from "../../../ui/SkeletonBlock";
import { useCartTopup } from "../topup-api";
import { TopupMini } from "./TopupMini";
import { TopupVariantRows } from "./TopupVariantRows";
import { topupCopy } from "./topup-copy";
import { saveTopupPosition, takeTopupPosition, useRailPosition } from "./topup-position";

type Selection = { product: string; anchor: HTMLButtonElement };
type Hint = NonNullable<NonNullable<Cart["promo"]>["hint"]>;

export function CartTopup({
  cart,
  currency,
  epoch,
  goal,
  hint,
  version,
  checking,
  refresh,
  change,
}: {
  cart: Cart;
  currency: string;
  epoch: number;
  goal: TopupGoal | null | undefined;
  hint?: Hint;
  version: readonly number[];
  checking: boolean;
  refresh: () => void;
  change: (line: CartLine, quantity: number, goal: string) => void;
}) {
  const navigate = useNavigate();
  const rail = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const [restoring] = useState(takeTopupPosition);
  const saved = useRef<{ goal: string; descriptor: TopupGoal; products: TopupTile[]; ids: string[] } | undefined>(
    undefined,
  );
  const [selection, select] = useState<Selection>();
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  const id = goal?.id ?? (checking ? saved.current?.goal : undefined) ?? "";
  const query = useCartTopup(epoch, id, version, !!goal && !checking && visible, () =>
    saved.current?.goal === id ? saved.current.ids : restoring?.goal === id ? restoring.ids : undefined,
  );
  const current =
    query.data?.goal && query.data.revision === cart.revision && query.data.goal.id === id ? query.data : undefined;
  const prior = saved.current?.goal === id ? saved.current.products : undefined;
  const products = current?.products ?? (checking || query.isFetching || query.isPending ? prior : undefined);
  const stale = !!query.data && !current;
  const loading = !!goal && !products && !query.isError && !stale;
  const pending = checking || query.isFetching || loading;
  const until = current?.goal?.validUntil ?? goal?.validUntil;
  const blocked = !current || pending || stale || query.isError || !visible || (until != null && Date.now() >= until);
  const progressGoal = current?.goal ?? goal ?? (checking ? saved.current?.descriptor : undefined);
  const hasTiles = !!products?.length && !query.isError;
  const matchesCodeMinimum =
    cart.promo?.reason === "minimum" &&
    (progressGoal ? progressGoal.matchesCodeMinimum : hint?.type === "code") &&
    (progressGoal ?? hint)?.missingMinor === cart.promo.missingMinor;
  const title = topupCopy(currency, progressGoal, hint);
  const showHeading = !matchesCodeMinimum || hasTiles;
  const showTopup = !!title && (showHeading || loading || query.isError);
  const picker = selection && products?.some(({ tile }) => tile.id === selection.product) ? selection : undefined;

  useEffect(() => {
    const visibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useEffect(() => {
    if (!until || !visible) return;
    const delay = Math.max(0, until - Date.now() + 50);
    if (delay > 2 ** 31 - 1) return;
    const timer = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(timer);
  }, [until, refresh, visible]);

  useEffect(() => {
    if (stale && !pending && visible) refresh();
  }, [stale, pending, visible, refresh]);

  const onRailScroll = useRailPosition(rail, current?.products, id, restoring);
  useLayoutEffect(() => {
    if (!current?.goal || !id) return;
    saved.current = {
      goal: id,
      descriptor: current.goal,
      products: current.products,
      ids: current.products.map(({ tile }) => tile.id),
    };
  }, [current, id]);

  useLayoutEffect(() => {
    if (showTopup) return;
    if (focused.current) {
      focused.current = false;
      document.querySelector<HTMLButtonElement>(".ct-footer button:enabled")?.focus({ preventScroll: true });
    }
    if (!checking) saved.current = undefined;
  }, [showTopup, checking]);

  useEffect(() => {
    if (selection && !picker && !pending) select(undefined);
  }, [picker, pending, selection]);

  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (action !== "BACK" && action !== "GO") return false;
      select(undefined);
      return true;
    },
    disabled: !picker,
    enableBeforeUnload: false,
  });

  if (!showTopup) return null;
  function remember() {
    const node = rail.current;
    if (!node || !products) return;
    saveTopupPosition({
      goal: id,
      ids: products.map(({ tile }) => tile.id),
      left: node.scrollLeft,
      top: window.scrollY,
    });
  }
  function add(line: CartLine, quantity: number) {
    if (blocked || !id || (until != null && Date.now() >= until)) return;
    change(line, quantity, id);
  }

  const progress = progressGoal
    ? proportionMinor(
        100,
        Math.max(0, Math.min(progressGoal.baseMinor, progressGoal.thresholdMinor)),
        progressGoal.thresholdMinor,
        "nearest",
      )
    : 0;
  const browseOffer = progressGoal?.offer;
  const link = hasTiles && !loading;
  return (
    <section
      className="ct-topup"
      aria-label="Добор"
      aria-busy={pending || undefined}
      data-covers-code-minimum={(matchesCodeMinimum && hasTiles) || undefined}
      onFocusCapture={() => {
        focused.current = true;
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) focused.current = false;
      }}
    >
      {showHeading && (
        <div className="ct-topup-heading">
          <h2 className="ct-goal" role="status" aria-live="polite">
            {pending && prior ? "Обновляем сумму…" : title}
          </h2>
          {!!link && (
            <Link
              className="ct-all-link"
              to={browseOffer ? "/sales" : "/catalog"}
              search={(previous) => ({ shop: previous.shop, ...(browseOffer && { offer: browseOffer }) })}
              aria-label="Все товары"
              aria-disabled={blocked || undefined}
              tabIndex={blocked ? -1 : 0}
              onClick={(event) => {
                if (blocked || (until != null && Date.now() >= until)) event.preventDefault();
                else if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) remember();
              }}
            >
              Все ›
            </Link>
          )}
        </div>
      )}
      {query.isError ? (
        <Card className="ct-rail-error">
          <p role="alert">{navigator.onLine ? "Не удалось загрузить товары" : "Нет связи"}</p>
          <Button variant="secondary" onClick={refresh}>
            Повторить
          </Button>
        </Card>
      ) : (loading || !!products?.length) && progressGoal ? (
        <>
          <div
            className={`ct-progress${pending ? " ct-pending" : ""}`}
            role="progressbar"
            aria-label="До выбранного порога"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-valuetext={pending ? "Обновляем сумму" : title}
          >
            <span
              style={{ width: `calc(100% * ${Math.max(0, progressGoal.baseMinor)} / ${progressGoal.thresholdMinor})` }}
            />
          </div>
          {loading ? (
            <div className="ct-rail" aria-hidden>
              <SkeletonBlock className="ct-skeleton" />
              <SkeletonBlock className="ct-skeleton" />
            </div>
          ) : (
            <div
              className="ct-rail"
              ref={rail}
              onScroll={onRailScroll}
              onFocusCapture={(event) => {
                const tile = event.target.matches(":focus-visible") && event.target.closest("article");
                if (!tile) return;
                const t = tile.getBoundingClientRect(),
                  r = event.currentTarget.getBoundingClientRect();
                if (t.left < r.left) event.currentTarget.scrollLeft -= r.left - t.left + 4;
                else if (t.right > r.right) event.currentTarget.scrollLeft += t.right - r.right + 4;
              }}
            >
              {products?.map((product) => (
                <TopupMini
                  key={product.tile.id}
                  {...{ product, cart, currency, blocked }}
                  open={() => {
                    remember();
                    void navigate({
                      to: "/p/$id",
                      params: { id: product.tile.id },
                      search: (previous) => ({ shop: previous.shop }),
                    });
                  }}
                  choose={(anchor) => select({ product: product.tile.id, anchor })}
                  add={(line) => add(line, line.quantity + 1)}
                />
              ))}
            </div>
          )}
        </>
      ) : null}
      {picker && (
        <AnchoredPopover anchor={picker.anchor} title="Выберите фасовку" onClose={() => select(undefined)}>
          <TopupVariantRows
            product={picker.product}
            goal={id}
            {...{ epoch, version, blocked, currency }}
            change={add}
          />
        </AnchoredPopover>
      )}
    </section>
  );
}
