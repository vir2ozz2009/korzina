import type { Cart } from "../../../shared/contracts/cart";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";

export function CartNotice({
  error,
  retry,
}: {
  cart: Cart | undefined;
  checking: boolean;
  error: boolean;
  confirmed: boolean;
  retry: () => void;
}) {
  if (error)
    return (
      <Card className="bg-status-danger! text-status-danger-foreground" role="alert">
        <p className="text-label">Не удалось проверить корзину</p>
        <Button variant="secondary" onClick={retry}>
          Повторить проверку
        </Button>
      </Card>
    );
  return null;
}
