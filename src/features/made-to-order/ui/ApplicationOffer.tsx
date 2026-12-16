import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ApplicationHistory, ApplicationOffer } from "../../../shared/contracts/made-to-order";
import { errorKind } from "../../../shared/http-error";
import { formatMinor, minorInput, parseMinorInput } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { ProductImage } from "../../../ui/ProductImage";
import { Sheet } from "../../../ui/Sheet";
import { StickyFooter } from "../../../ui/StickyFooter";
import { TextArea } from "../../../ui/TextArea";
import { useCart } from "../../cart";
import { useApplicationCommand } from "../api";
export function OfferCard({
  data,
  offer,
  seller,
  edit,
}: {
  data: ApplicationHistory;
  offer: ApplicationOffer;
  seller: boolean;
  edit: () => void;
}) {
  const cart = useCart(),
    navigate = useNavigate(),
    inCart = cart.query.data?.lines.some((line) => line.offer?.offerId === offer.id);
  const row = {
    variantId: `offer:${offer.id}`,
    offer: { applicationId: data.id, offerId: offer.id, description: offer.description },
    productId: data.productId,
    name: data.name,
    unit: offer.description,
    image: data.image,
    quantity: 1,
    priceMinor: offer.amountMinor,
    stock: null,
    available: true,
  };
  return (
    <Card className="m-offer">
      <div className="flex-row">
        <ProductImage image={data.image} alt={data.name} className="thumb" />
        <span className="grow">
          <strong>{data.name}</strong>
          <small>На заказ</small>
        </span>
      </div>
      <p>{offer.description}</p>
      <strong className="offer-price">{formatMinor(offer.amountMinor, data.currency)}</strong>
      <Button
        full
        disabled={!data.available || (!seller && !cart.query.data)}
        loading={cart.pendingProducts.has(data.productId)}
        variant={!seller && inCart ? "secondary" : "primary"}
        onClick={() => (seller ? edit() : inCart ? void navigate({ to: "/cart" }) : cart.change(row, 1, data.currency))}
      >
        {seller ? "Изменить цену" : inCart ? "Перейти в корзину" : "В корзину"}
      </Button>
    </Card>
  );
}
export function OfferEditor({ data, store, close }: { data: ApplicationHistory; store?: string; close: () => void }) {
  const current = data.currentOffer ?? data.entries.find((entry) => entry.offer?.id === data.offerId)?.offer;
  const [amount, setAmount] = useState(
      current ? minorInput(current.amountMinor, data.currency).replace(/,0+$/u, "") : "",
    ),
    [text, setText] = useState(current?.description ?? data.initialText.slice(0, 300) ?? "");
  const command = useApplicationCommand<{ expectedRevision: number; amountMinor: number; description: string }, object>(
    `applications/${data.id}/offer`,
    store,
  );
  const locked = command.isPending || (!!command.error && errorKind(command.error) === "retry");
  const value = parseMinorInput(amount.replace(",", "."), data.currency),
    valid = value !== undefined && value > 0 && value <= 1_000_000_000_000 && text.trim().length > 0;
  return (
    <Sheet
      open
      title="Предложить цену"
      onOpenChange={(open) => {
        if (!open) close();
      }}
      form
    >
      <div className="made-order">
        <div className="stack m-quote-editor">
          <Input
            disabled={locked}
            label="Сумма"
            unit={
              new Intl.NumberFormat("ru-RU", { style: "currency", currency: data.currency })
                .formatToParts(0)
                .find((part) => part.type === "currency")?.value ?? data.currency
            }
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <TextArea
            disabled={locked}
            label="Описание"
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {command.error && (
            <p className="error" role="alert">
              {command.error.message}
            </p>
          )}
          <StickyFooter>
            {" "}
            <Button
              full
              disabled={!valid || command.isPending}
              loading={command.isPending}
              onClick={() =>
                valid &&
                command.mutate(
                  { expectedRevision: data.revision, amountMinor: value as number, description: text.trim() },
                  { onSuccess: close },
                )
              }
            >
              {command.error && errorKind(command.error) === "retry" ? "Проверить отправку" : "Отправить"}
            </Button>
          </StickyFooter>
        </div>
      </div>
    </Sheet>
  );
}
