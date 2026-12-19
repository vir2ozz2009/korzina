import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useRef, useState } from "react";
import type { CatalogImage } from "../../../shared/contracts/catalog";
import { useFeature } from "../../../shared/useFeature";
import { Button } from "../../../ui/Button";

const Request = lazy(() => import("./RequestSheet").then((m) => ({ default: m.RequestSheet })));
export function MadeOrderButton({
  id,
  name,
  image,
  compact = false,
  disabled = false,
}: {
  id: string;
  name: string;
  image: CatalogImage | null;
  compact?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false),
    trigger = useRef<HTMLButtonElement>(null),
    navigate = useNavigate(),
    enabled = useFeature("madeToOrder");
  if (!enabled) return null;
  return (
    <>
      {compact ? (
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          className="h-11 rounded-pill bg-primary px-3 text-caption text-primary-foreground"
          onClick={() => setOpen(true)}
        >
          Заказать
        </button>
      ) : (
        <Button ref={trigger} size="lg" full disabled={disabled} onClick={() => setOpen(true)}>
          Заказать
        </Button>
      )}
      {open && (
        <Suspense fallback={null}>
          <Request
            id={id}
            name={name}
            image={image}
            returnFocus={trigger}
            close={() => setOpen(false)}
            onCreated={(application) => {
              setOpen(false);
              void navigate({ to: "/applications/$id", params: { id: application } });
            }}
          />
        </Suspense>
      )}
    </>
  );
}
