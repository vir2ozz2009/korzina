import { ChartNoAxesColumn } from "lucide-react";
import type { SellerProductRow } from "../../../../shared/contracts/seller-catalog";
import { Button } from "../../../../ui/Button";
import { IconButton } from "../../../../ui/IconButton";
import { Switch } from "../../../../ui/Switch";

export function CatalogProductActions({
  row,
  disabled,
  canWrite,
  sale,
  show,
  statistics,
}: {
  row: SellerProductRow;
  disabled: boolean;
  canWrite: boolean;
  sale: () => void;
  show: () => void;
  statistics?: () => void;
}) {
  if (!canWrite && !statistics) return null;
  return (
    <div className="row-actions">
      {statistics && row.status !== "hidden" && (
        <IconButton aria-label={`Статистика продаж: ${row.name}`} onClick={statistics}>
          <ChartNoAxesColumn size={20} />
        </IconButton>
      )}
      {canWrite &&
        (row.status === "hidden" ? (
          <Button variant="secondary" disabled={disabled} onClick={show}>
            Показать
          </Button>
        ) : (
          <Switch
            label=""
            aria-label={`В продаже: ${row.name}`}
            checked={row.status === "selling"}
            disabled={disabled}
            onChange={sale}
          />
        ))}
    </div>
  );
}
