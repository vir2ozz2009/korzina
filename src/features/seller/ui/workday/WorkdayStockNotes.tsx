import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { SellerWorkday } from "../../../../shared/contracts/workday";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { ProductImage } from "../../../../ui/ProductImage";
export function WorkdayStockNotes({ notes, store }: { notes: SellerWorkday["stockNotes"]; store: string }) {
  const navigate = useNavigate();
  return notes?.map((note) => {
    const open = () => void navigate({ to: "/seller/products/$id", params: { id: note.productId }, search: { store } });
    return (
      <div key={note.id} className="made-order">
        <Card className="m-workday-note">
          <h2 className="text-title-3">Закончился товар</h2>
          <button type="button" className="m-row" onClick={open}>
            <ProductImage image={note.image} alt={note.name} className="thumb" />
            <span className="grow">
              <strong>{note.name}</strong>
              <small className="block">{note.unit} · Нет в наличии</small>
              {note.waitingCount > 0 && <span className="demand">Ждут {note.waitingCount}</span>}
            </span>
            <ChevronRight size={18} />
          </button>
          <Button full variant="secondary" onClick={open}>
            Открыть товар
          </Button>
        </Card>
      </div>
    );
  });
}
