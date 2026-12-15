import { Eye, Send } from "lucide-react";
import { useState } from "react";
import { emptyBroadcast, prepareBroadcast } from "../../../../shared/broadcast-drafts";
import type { PromoOffer } from "../../../../shared/contracts/promo";
import { formatOfferPeriod } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import { StatusPill } from "../../../../ui/StatusPill";
import { StickyFooter } from "../../../../ui/StickyFooter";
import type { PromoCatalog } from "./api";
import { classify } from "./mechanics";
import { OfferSentence, offerSentenceText, sellerConditions, sentenceTerms } from "./OfferSentence";
import { promoBenefit } from "./PromoPresentation";
import { PromoResults } from "./PromoResults";
import { MechanicMark } from "./R7Row";
export function R7OfferDetail({
  current,
  currency,
  catalog,
  zone,
  store,
  account,
  publish,
  edit,
  review,
  example,
  disable,
  enable,
  repeat,
  busy,
  error,
  broadcast,
  openOrder,
}: {
  current: PromoOffer;
  currency: string;
  catalog?: PromoCatalog;
  zone: string;
  store: string;
  account: string;
  publish: boolean;
  edit: () => void;
  review: () => void;
  example: () => void;
  disable: () => void;
  enable: () => void;
  repeat: () => void;
  busy: boolean;
  error?: string;
  broadcast: () => void;
  openOrder: (n: number) => void;
}) {
  const { terms, status } = current,
    id = classify(terms),
    [copy, setCopy] = useState(false);
  const labels = {
    active: "Действует",
    scheduled: "Запланирована",
    draft: "Черновик",
    disabled: "Выключена",
    ended: "Завершена",
  };
  const first = terms.fromDate,
    last = terms.throughDate;
  const period =
    first && last && first.slice(0, 7) === last.slice(0, 7)
      ? `${Number(first.slice(-2))}–${new Date(`${last}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "UTC", ...(last.slice(0, 4) !== new Date().getFullYear().toString() ? { year: "numeric" } : {}) })}`
      : formatOfferPeriod(first, last, zone);
  const conditions = sellerConditions(id, sentenceTerms(terms, currency, catalog))
    .filter((c) => c.field !== "Когда действует")
    .map((c) => c.label);
  if (first || last) conditions.unshift(period);
  const places =
    status !== "active"
      ? status === "draft"
        ? "После включения"
        : status === "scheduled"
          ? "После запуска"
          : "Сейчас не действует"
      : id === "gift"
        ? "В карточке товара и в корзине"
        : id === "combo" && terms.kind !== "code"
          ? "На главной, в товаре и корзине"
          : "В корзине";
  function tell() {
    const scope = terms.scope;
    const ids =
      terms.group?.type === "bundle"
        ? terms.group.components.map((c) => catalog?.variants.find((v) => v.id === c.variantId)?.productId)
        : scope.type === "products"
          ? scope.ids
          : scope.type === "variants"
            ? scope.ids.map((id) => catalog?.variants.find((v) => v.id === id)?.productId)
            : [];
    const unique = [...new Set(ids)];
    prepareBroadcast(`${store}:${account}`, {
      ...emptyBroadcast(),
      title: promoBenefit(terms, currency),
      text:
        offerSentenceText(terms, currency, catalog) +
        (last
          ? `. До ${new Date(`${last}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "UTC", ...(last.slice(0, 4) !== new Date().getFullYear().toString() ? { year: "numeric" } : {}) })}`
          : ""),
      productId: unique.length === 1 ? (unique[0] ?? null) : null,
    });
    broadcast();
  }
  return (
    <div className="r7-production">
      <div className="r7-promo-detail r7-revision7 r8-detail r7-footer-space">
        <Card>
          <button type="button" className="r6-detail-edit" onClick={edit} disabled={busy}>
            <div className="r7-detail-top">
              <MechanicMark id={id} on={status === "active"} />
              <div className="r7-copy">
                <strong>{terms.name}</strong>
              </div>
              <StatusPill tone={status === "active" ? "success" : status === "scheduled" ? "warning" : "neutral"}>
                {labels[status]}
              </StatusPill>
            </div>
            <div className="r7-display">{promoBenefit(terms, currency)}</div>
            <div>
              <p className="r6-eyebrow">Покупатель увидит</p>
              <p className="r6-detail-sentence">
                <OfferSentence terms={terms} currency={currency} catalog={catalog} />
              </p>
            </div>
            <p className="r6-detail-seller">
              <span>Условия для вас</span>
              {conditions.join(" · ") || "Без срока и ограничений"}
            </p>
          </button>
          {!!terms.totalLimit && (
            <div className="r6-limit">
              <span>
                Использовано {current.used} из {terms.totalLimit}
              </span>
              <div
                role="progressbar"
                aria-label="Применения акции"
                aria-valuemin={0}
                aria-valuemax={terms.totalLimit}
                aria-valuenow={current.used}
              >
                <i style={{ width: `${Math.min(100, (current.used / terms.totalLimit) * 1e2)}%` }} />
              </div>
            </div>
          )}
          {terms.code && (
            <>
              <div className="r7-copyfield">
                <div>
                  <small>Код</small>
                  <b>{terms.code}</b>
                </div>
                <Button
                  variant="soft"
                  onClick={() => void navigator.clipboard.writeText(terms.code ?? "").then(() => setCopy(true))}
                >
                  {copy ? "Скопировано" : "Скопировать"}
                </Button>
              </div>
              <p className="r7-muted">{terms.publicInCart ? "Код видят все" : "Только по рассылке"}</p>
            </>
          )}
        </Card>
        {!["scheduled", "draft"].includes(status) && (
          <PromoResults
            offer={current}
            store={store}
            account={account}
            currency={currency}
            zone={zone}
            openOrder={openOrder}
          />
        )}
        <Card className="r7-links-card r8-links">
          <ListItem
            title="Как увидит покупатель"
            description={places}
            icon={
              <IconSquare>
                <Eye size={20} />
              </IconSquare>
            }
            onClick={example}
          />
          {publish && status === "active" && (
            <ListItem
              title="Рассказать покупателям"
              description="Сообщение в Telegram"
              icon={
                <IconSquare>
                  <Send size={20} />
                </IconSquare>
              }
              onClick={tell}
            />
          )}
        </Card>
        {error && <p role="alert">{error}</p>}
        <StickyFooter floating>
          <div className="r7-footer-stack">
            <Button
              full
              size="lg"
              disabled={busy}
              onClick={
                status === "ended" ? repeat : status === "disabled" ? enable : status === "draft" ? review : edit
              }
            >
              {status === "ended"
                ? "Повторить"
                : status === "disabled"
                  ? "Включить"
                  : status === "draft"
                    ? "Опубликовать"
                    : "Изменить условия"}
            </Button>
            {status !== "ended" && (
              <Button
                full
                size="lg"
                variant="secondary"
                disabled={busy}
                onClick={status === "active" || status === "scheduled" ? disable : edit}
              >
                {status === "scheduled" ? "Отменить запуск" : status === "active" ? "Выключить" : "Изменить условия"}
              </Button>
            )}
          </div>
        </StickyFooter>
      </div>
    </div>
  );
}
