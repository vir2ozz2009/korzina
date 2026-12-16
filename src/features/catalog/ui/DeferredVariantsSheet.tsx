import { useBlocker, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import { useFeature } from "../../../shared/useFeature";
import { AnchoredPopover } from "../../../ui/AnchoredPopover";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import { useProduct } from "../product-api";
import type { VariantsSheet as VariantRows } from "./VariantsSheet";

// Keep the public export while replacing the former sheet in every existing list entry.
export function VariantsSheet({ id, onClose }: { id: string; onClose?: () => void }) {
  const restock = useFeature("restockAsk"),
    product = useProduct(id);
  const [restockLayout, setRestockLayout] = useState<boolean>();
  useEffect(() => {
    if (product.data && restockLayout === undefined)
      setRestockLayout(restock && !!(product.data.madeToOrder || product.data.variants.some((row) => row.canRestock)));
  }, [product.data, restock, restockLayout]);
  const [Content, setContent] = useState<typeof VariantRows>();
  const [failed, setFailed] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    void attempt;
    import("./VariantsSheet").then((module) => setContent(() => module.VariantsSheet)).catch(() => setFailed(true));
  }, [attempt]);
  const [anchor] = useState(() => {
    const origin = document.activeElement as HTMLElement | null;
    return origin?.closest(".t145-tile")?.querySelector<HTMLElement>(".t145-circle") ?? origin;
  });
  const epoch = useRef(buyerSessionEpoch());
  const navigate = useNavigate(),
    router = useRouter(),
    search = useSearch({ strict: false });
  const close = () => {
    if (onClose) onClose();
    else if ((router.state.location.state.__TSR_index ?? 0) > 0) router.history.back();
    else void navigate({ to: ".", search: { ...search, variants: undefined }, replace: true, resetScroll: false });
  };
  useBlocker({
    shouldBlockFn: () => {
      close();
      return true;
    },
    disabled: !onClose,
    enableBeforeUnload: false,
  });
  useEffect(() => {
    if (epoch.current !== buyerSessionEpoch()) close();
  });
  const content = (
    <>
      {Content && (restockLayout !== undefined || product.isError) ? (
        <Content id={id} restockLayout={restockLayout} />
      ) : (
        <div className="b2-variant-rows" aria-busy={!failed || undefined}>
          <div className="b2-variant-row">
            <div className="b2-variant-label">
              <small role="status">{failed ? "Не удалось загрузить фасовки" : "Загрузка…"}</small>
            </div>
            <div className="b2-variant-price" />
            <div className="b2-variant-action">
              {failed && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFailed(false);
                    retry((n) => n + 1);
                  }}
                >
                  Повторить
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
  return restockLayout ? (
    <Sheet
      open
      title="Фасовки"
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      {content}
    </Sheet>
  ) : (
    <AnchoredPopover anchor={anchor} title="Выберите фасовку" onClose={close}>
      {content}
    </AnchoredPopover>
  );
}
