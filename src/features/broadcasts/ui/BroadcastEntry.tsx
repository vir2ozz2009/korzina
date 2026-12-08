import { ChevronRight, Megaphone } from "lucide-react";
import { emptyBroadcast, prepareBroadcast } from "../../../shared/broadcast-drafts";
import type { PromoOffer } from "../../../shared/contracts/promo";
import { formatMinor, fromBasisPoints } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
export function BroadcastEntry({ open }: { open: () => void }) {
  return (
    <Card>
      <button
        type="button"
        className="b144-link-row flex min-h-14 w-full items-center gap-3 text-left text-label"
        onClick={open}
      >
        <Megaphone size={22} />
        <span className="flex-1">Рассылка</span>
        <ChevronRight size={20} />
      </button>
    </Card>
  );
}
export function BroadcastPromotionEntry({
  offer,
  currency,
  identity,
  open,
}: {
  offer: PromoOffer;
  currency: string;
  identity: string;
  open: () => void;
}) {
  if (offer.status !== "active" || offer.personalListing) return null;
  const { terms } = offer;
  function fill() {
    const benefit = terms.delivery
      ? "Бесплатная доставка"
      : terms.group?.type === "gift"
        ? `${terms.group.buy + terms.group.gift} по цене ${terms.group.buy}`
        : terms.group?.type === "bundle"
          ? `Набор за ${formatMinor(terms.group.priceMinor, currency)}`
          : terms.discount.type === "percent"
            ? `Скидка ${fromBasisPoints(terms.discount.value)} %`
            : `Скидка ${formatMinor(terms.discount.value, currency)}`;
    const scope = {
      all: "на товары",
      categories: "на выбранные категории",
      products: "на выбранные товары",
      variants: "на выбранные фасовки",
    }[terms.scope.type];
    const period =
      [terms.fromDate && `С ${terms.fromDate}`, terms.throughDate && `по ${terms.throughDate} включительно`]
        .filter(Boolean)
        .join(" ") || "Без срока";
    prepareBroadcast(identity, {
      ...emptyBroadcast(),
      title: terms.name,
      text: [`${benefit} ${scope}${terms.code ? ` по коду ${terms.code}` : ""}.`, period].join("\n"),
    });
    open();
  }
  return (
    <Button full variant="secondary" onClick={fill}>
      Сообщить в Telegram
    </Button>
  );
}
