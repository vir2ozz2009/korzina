import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, X } from "lucide-react";
import type { CartLine } from "../../../shared/contracts/cart";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { IconButton } from "../../../ui/IconButton";
import { ProductImage } from "../../../ui/ProductImage";
export function OfferCartLine({
  line,
  currency,
  disabled,
  remove,
}: {
  line: CartLine;
  currency: string;
  disabled?: boolean;
  remove: () => void;
}) {
  const navigate = useNavigate();
  if (!line.offer) return null;
  return (
    <div className="made-order">
      <Card className="m-quote-line">
        <div className="flex-row">
          <ProductImage image={line.image} alt={line.name} className="thumb" />
          <span className="grow">
            <strong>{line.name}</strong>
            <small className="block">{line.offer.description}</small>
          </span>
          <IconButton aria-label="Удалить предложение" disabled={disabled} onClick={remove}>
            <X size={20} />
          </IconButton>
        </div>
        <div className="flex-row">
          <span className="pill">На заказ</span>
          <span className="grow" aria-hidden />
          <strong>{formatMinor(line.priceMinor, currency)}</strong>
        </div>
        {line.available && (
          <Link to="/applications/$id" params={{ id: line.offer.applicationId }} className="link">
            В чат заявки <ChevronRight size={16} />
          </Link>
        )}
        {!line.available && (
          <div className="line-problem" role="alert">
            <strong>{line.offer.state === "closed" ? "Заявка закрыта" : "Магазин изменил предложение"}</strong>
            {line.offer.state !== "closed" && line.offer.currentAmountMinor && (
              <p>
                {line.offer.currentDescription} · {formatMinor(line.offer.currentAmountMinor, currency)}
              </p>
            )}
            <Button
              full
              variant="secondary"
              onClick={() =>
                void navigate({ to: "/applications/$id", params: { id: line.offer?.applicationId ?? "" } })
              }
            >
              Посмотреть в чате
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
