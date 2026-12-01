import { Button } from "../../../ui/Button";
import { StickyFooter } from "../../../ui/StickyFooter";

export function CartContinueButton({
  amount,
  needsAddress,
  needsContact,
  disabled,
  loading,
  onClick,
  actionLabel = "Продолжить",
}: {
  amount: string;
  needsAddress: boolean;
  needsContact: boolean;
  disabled: boolean;
  loading?: boolean;
  onClick?: () => void;
  actionLabel?: string;
}) {
  const subtitle = needsAddress
    ? "Укажите адрес доставки"
    : needsContact
      ? "Войдите через Telegram или укажите номер"
      : undefined;
  return (
    <StickyFooter floating>
      <Button full size="xl" className="shadow-float" {...{ disabled, loading, subtitle, onClick }}>
        {subtitle ? "К времени и оплате" : `${actionLabel} · ${amount}`}
      </Button>
    </StickyFooter>
  );
}
