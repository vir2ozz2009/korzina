// Markup from approved MagicPath revision 483467944450461696; terms come from the existing promo contract.

import { X } from "lucide-react";
import { isValidElement, type ReactNode } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { currencyUnit } from "../../../../shared/money";
import type { PromoCatalog } from "./api";
import { sentenceTerms, type Terms } from "./sentence-terms";

export { sentenceTerms } from "./sentence-terms";

import { classify } from "./mechanics";

const moneyText = (v: string, unit: string) =>
  `${v ? Number(v.replace(",", ".")).toLocaleString("ru-RU") : "…"}\u00a0${unit}`;
const isDelivery = (id: string, t: Terms) => id === "delivery" || t.type === "delivery";
export function sellerConditions(
  id: string,
  t: Terms,
): {
  field: string;
  label: string;
  required?: boolean;
}[] {
  const exact = ["first", "exact"].includes(t.purchase),
    delivery = isDelivery(id, t);
  return [
    ...(t.from || t.through
      ? [
          {
            field: "Когда действует",
            label: [t.from && dateText(t.from), t.through && `по ${dateText(t.through)}`].filter(Boolean).join(" — "),
          },
        ]
      : []),
    ...(t.total
      ? [
          {
            field: "Применений всего",
            label: `Не больше ${t.total} раз`,
          },
        ]
      : []),
    ...(exact
      ? [
          {
            field: "Кому скидка",
            label: "Один раз на покупателя для этой покупки",
            required: true,
          },
        ]
      : t.personal
        ? [
            {
              field: "Одному покупателю",
              label: t.personal === "1" ? "Один раз на покупателя" : `${t.personal} раз на покупателя`,
            },
          ]
        : []),
    ...(!delivery && (t.confirmed || !!t.purchase || !!t.personal)
      ? [
          {
            field: "Кому скидка",
            label: "Только через Telegram",
            required: !!t.purchase || !!t.personal,
          },
        ]
      : []),
    ...(t.groupLimit
      ? [
          {
            field: "Лимит в заказе",
            label: `Не больше ${t.groupLimit} ${id === "combo" ? "наборов" : "применений"} в заказе`,
          },
        ]
      : []),
  ];
}
function dateText(s: string) {
  return new Date(`${s}T12:00:00Z`).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
function PromoSentence({
  id,
  t,
  unit,
  open,
  remove,
}: {
  id: string;
  t: Terms;
  unit: string;
  open?: (field: string) => void;
  remove?: (field: string) => void;
}) {
  const requiredMinimum = id === "amount" || id === "delivery",
    group = id === "gift" || id === "combo",
    delivery = isDelivery(id, t);
  const token = (text: string, field: string, optional = false): ReactNode =>
    open ? (
      <span className="r6-token-wrap">
        <button type="button" className="r6-token" aria-label={`Изменить: ${field}`} onClick={() => open(field)}>
          {text}
        </button>
        {optional && remove && (
          <button
            type="button"
            className="r6-token-remove"
            aria-label={`Убрать: ${field}`}
            onClick={() => remove(field)}
          >
            <X size={13} />
          </button>
        )}
      </span>
    ) : (
      text
    );
  const scope = scopeText(t);
  return (
    <>
      {delivery ? (
        id === "delivery" ? (
          "Бесплатная доставка"
        ) : (
          token("Бесплатная доставка", "Выгода")
        )
      ) : id === "gift" ? (
        <>
          {token(String(Number(t.buy || 0) + Number(t.amount || 0)), "В подарок")} по цене{" "}
          {token(t.buy || "…", "Купить")} на {token(scope, "На какие товары")}
        </>
      ) : id === "combo" ? (
        <>
          {token(scope, "На какие товары")} вместе за {token(moneyText(t.amount, unit), "Выгода")}
        </>
      ) : id === "price" ? (
        <>Цена {token(moneyText(t.amount, unit), "Выгода")}</>
      ) : (
        <>Скидка {token(t.type === "fixed" ? moneyText(t.amount, unit) : `${t.amount || "…"}%`, "Выгода")}</>
      )}
      {t.kind === "code" && <> по коду {token(t.code || "…", "Код")}</>}
      {t.purchase === "first" ? (
        <> на {token("первый заказ", "Кому скидка")}</>
      ) : t.purchase === "exact" ? (
        <> на {token(t.purchaseNumber === "2" ? "второй заказ" : `заказ №${t.purchaseNumber}`, "Кому скидка")}</>
      ) : t.purchase === "from" ? (
        <>
          {" "}
          начиная с {token(t.purchaseNumber === "3" ? "третьего заказа" : `заказа №${t.purchaseNumber}`, "Кому скидка")}
        </>
      ) : null}
      {(requiredMinimum || t.minimum) && (
        <>
          {" "}
          {delivery ? "от" : t.purchase || group || t.kind === "code" ? "при заказе от" : "на заказ от"}{" "}
          {token(moneyText(t.minimum, unit), "Сумма заказа", !requiredMinimum)}
        </>
      )}
      {!delivery && t.quantity && <> от {token(`${t.quantity} шт.`, "Минимум товаров", true)}</>}
      {!delivery && !group && t.scope !== "Все" && <> на {token(scope, "На какие товары", true)}</>}
      {!delivery && t.type === "percent" && t.cap && (
        <>, но не больше {token(moneyText(t.cap, unit), "Предел скидки", true)}</>
      )}
    </>
  );
}
function scopeText(t: Terms) {
  if (t.scope === "Все") return "все товары";
  const names = [...new Set(t.selected.map((n) => (t.scope === "Фасовки" ? n : n.split(" · ")[0])))];
  if (names.length > 1) {
    const n = names.length,
      word =
        n % 100 >= 11 && n % 100 <= 14
          ? "товаров"
          : n % 10 === 1
            ? "товар"
            : n % 10 >= 2 && n % 10 <= 4
              ? "товара"
              : "товаров";
    return `${n} ${t.scope === "Категории" ? (n === 1 ? "категорию" : "категории") : word}`;
  }
  const name = names[0];
  return name ? name[0].toLocaleLowerCase("ru-RU") + name.slice(1) : "выбранные товары";
}
// Derive plain copy from the same JSX as the editor, detail, example and message.
function promoSentenceText(id: string, t: Terms, unit: string): string {
  function text(n: ReactNode): string {
    if (n == null || typeof n === "boolean") return "";
    if (Array.isArray(n)) return n.map(text).join("");
    if (typeof n === "string" || typeof n === "number") return String(n);
    return isValidElement<{ children?: ReactNode }>(n) ? text(n.props.children) : "";
  }
  return text(
    PromoSentence({
      id,
      t,
      unit,
    }),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function OfferSentence({
  terms,
  currency,
  catalog,
  open,
  remove,
}: {
  terms: PromoTerms;
  currency: string;
  catalog?: PromoCatalog;
  open?: (field: string) => void;
  remove?: (field: string) => void;
}) {
  return (
    <PromoSentence
      id={classify(terms)}
      t={sentenceTerms(terms, currency, catalog)}
      unit={currencyUnit(currency)}
      open={open}
      remove={remove}
    />
  );
}
export const offerSentenceText = (terms: PromoTerms, currency: string, catalog?: PromoCatalog) =>
  promoSentenceText(classify(terms), sentenceTerms(terms, currency, catalog), currencyUnit(currency));
