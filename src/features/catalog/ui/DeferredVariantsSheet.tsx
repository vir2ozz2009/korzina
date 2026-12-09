import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "../../../ui/Button";
import { Sheet } from "../../../ui/Sheet";
import type { VariantsSheet as VariantsContent } from "./VariantsSheet";

export function VariantsSheet({ id, onClose }: { id: string; onClose?: () => void }) {
  const [Content, setContent] = useState<typeof VariantsContent>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const navigate = useNavigate(),
    router = useRouter(),
    search = useSearch({ strict: false });
  const close = () => {
    if (onClose) onClose();
    else if ((router.state.location.state.__TSR_index ?? 0) > 0) router.history.back();
    else void navigate({ to: ".", search: { ...search, variants: undefined }, replace: true, resetScroll: false });
  };
  useEffect(() => {
    void attempt;
    import("./VariantsSheet")
      .then((module) => {
        setContent(() => module.VariantsSheet);
      })
      .catch(() => {
        setFailed(true);
      });
  }, [attempt]);
  if (Content) return <Content id={id} onClose={close} />;
  return (
    <Sheet
      open
      title="Выберите фасовку"
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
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
    </Sheet>
  );
}
