import type { ReactNode } from "react";
export function OfferFields({
  children,
  disabled,
  changed,
}: {
  children: ReactNode;
  disabled: boolean;
  changed: () => void;
}) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: native buttons dispatch click on keyboard activation as well.
    <fieldset
      className="space-y-4"
      disabled={disabled}
      onChange={changed}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button[aria-pressed="false"]')) changed();
      }}
    >
      {children}
    </fieldset>
  );
}

export function offerSheet({
  discard,
  showExample,
  confirmGroup,
  hasResult,
  unknown,
  onBack,
  closeExample,
  cancelGroup,
}: {
  discard: boolean;
  showExample: boolean;
  confirmGroup: boolean;
  hasResult: boolean;
  unknown: boolean;
  onBack?: () => void;
  closeExample: () => void;
  cancelGroup: () => void;
}) {
  const title = discard
    ? "Закрыть без выдачи?"
    : showExample
      ? "Корзина · пример"
      : confirmGroup && !hasResult
        ? "Подтвердите выдачу"
        : "Личная скидка";
  const sheetBack = showExample
    ? closeExample
    : confirmGroup && !hasResult
      ? unknown
        ? undefined
        : cancelGroup
      : onBack;
  return { title, sheetBack };
}
