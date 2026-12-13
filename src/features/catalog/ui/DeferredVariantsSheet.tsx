import { useBlocker, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { buyerSessionEpoch } from "../../../shared/buyer-session-epoch";
import { AnchoredPopover } from "../../../ui/AnchoredPopover";
import { Button } from "../../../ui/Button";
import type { VariantsSheet as VariantRows } from "./VariantsSheet";

// Keep the public export while replacing the former sheet in every existing list entry.
export function VariantsSheet({ id, onClose }: { id: string; onClose?: () => void }) {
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
  return (
    <AnchoredPopover anchor={anchor} title="Выберите фасовку" onClose={close}>
      {Content ? (
        <Content id={id} />
      ) : (
        <div>
          <p role="status" className="text-small text-muted-foreground">
            {failed ? "Не удалось загрузить фасовки" : "Загрузка…"}
          </p>
          {failed && (
            <Button
              onClick={() => {
                setFailed(false);
                retry((n) => n + 1);
              }}
            >
              Повторить
            </Button>
          )}
        </div>
      )}
    </AnchoredPopover>
  );
}
