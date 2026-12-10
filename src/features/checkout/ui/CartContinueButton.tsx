import { Button } from "../../../ui/Button";
import { StickyFooter } from "../../../ui/StickyFooter";

export function CartContinueButton({
  amount,
  disabled,
  loading,
  onClick,
  actionLabel = "К оформлению",
}: {
  amount: string;
  needsAddress: boolean;
  needsContact: boolean;
  disabled: boolean;
  loading?: boolean;
  onClick?: () => void;
  actionLabel?: string;
}) {
  return (
    <StickyFooter floating>
      <Button full size="lg" className="shadow-float" {...{ disabled, loading, onClick }}>
        {`${actionLabel} · ${amount}`}
      </Button>
    </StickyFooter>
  );
}
