import type { catalogProductContract } from "../../../shared/contracts/catalog";
import { useFeature } from "../../../shared/useFeature";
import { Button } from "../../../ui/Button";
import { MadeOrderButton, RestockButton } from "../../made-to-order";

type Product = ReturnType<typeof catalogProductContract.parse>;
export function ProductPurchaseAction({
  data,
  variant,
  choose,
}: {
  data: Product;
  variant: Product["variants"][number];
  choose: () => void;
}) {
  const restock = useFeature("restockAsk");
  if (data.variants.length > 1)
    return (
      <Button full onClick={choose}>
        Выбрать фасовку
      </Button>
    );
  if (data.madeToOrder)
    return (
      <MadeOrderButton id={data.id} name={data.name} image={data.images[0] ?? null} disabled={!variant.available} />
    );
  return restock && variant.canRestock ? (
    <RestockButton variantId={variant.id} />
  ) : (
    <Button full disabled>
      {variant.paused ? "Продажи на паузе" : "Нет в наличии"}
    </Button>
  );
}
