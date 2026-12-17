import type { PromoTerms } from "../../../src/shared/contracts/promo";
import { defaultShopTimeZone, formatOfferPeriod } from "../../../src/shared/datetime";
import { formatMinor } from "../../../src/shared/money";
import type { CardContext, Notice } from "../seller-orders/notification-card";
import { saveAction } from "../seller-orders/notification-card";

export const promoReasons = [
  "Отказались от скидок",
  "Telegram не подключён",
  "Бот недоступен",
  "Доступность не подтверждена",
] as const;
export function promoAvailability(storage: DurableObjectStorage, customer: string, bot?: string) {
  if (storage.sql.exec("SELECT 1 FROM promo_preferences WHERE customer=? AND enabled=0", customer).toArray().length)
    return "покупатель отказался от скидок";
  if (!/^telegram:\d+$/.test(customer)) return "Telegram не подключён";
  if (!bot) return "бот недоступен";
  const channel = storage.sql
    .exec<{ available: number }>(
      "SELECT available FROM notification_channels WHERE bot=? AND customer=?",
      bot,
      customer,
    )
    .toArray()[0];
  return channel ? (channel.available ? undefined : "бот недоступен") : "доступность не подтверждена";
}
export function queuePersonalOffer(
  storage: DurableObjectStorage,
  offer: string,
  customer: string,
  notify: boolean,
  bot?: string,
) {
  storage.sql.exec("UPDATE personal_offer_links SET notify_telegram=? WHERE offer_id=?", +notify, offer);
  if (!notify) return;
  const reason = promoAvailability(storage, customer, bot),
    now = Date.now();
  if (reason) {
    storage.sql.exec("UPDATE personal_offer_links SET notification_reason=? WHERE offer_id=?", reason, offer);
    return;
  }
  storage.sql.exec(
    "INSERT OR IGNORE INTO workday_notice(id,kind,recipient,product_id,created_at,expires_at,expanded) VALUES(?,'promo',?,?,?,?,1)",
    `promo:${offer}`,
    customer.slice(9),
    offer,
    now,
    now + 86_400_000,
  );
  storage.sql.exec(
    "INSERT OR IGNORE INTO workday_notice_delivery(event,recipient,due_at,bot,outcome,reason) VALUES(?,?,?,?,?,?)",
    `promo:${offer}`,
    customer.slice(9),
    now,
    bot ?? null,
    reason ? "failed" : null,
    reason ?? null,
  );
}
export function notificationLabel(
  requested: boolean,
  outcome: string | null | undefined,
  reason: string | null | undefined,
) {
  if (!requested) return "Уведомление не запрошено";
  if (outcome === "sent") return "Отправлено";
  if (outcome === "unknown") return "Результат отправки неизвестен";
  if ((outcome === null || outcome === "queued") && !reason) return "Ожидает отправки";
  if (reason || outcome) return `Не отправлено: ${reason ?? "предложение больше не действует"}`;
  return "Ожидает отправки";
}
export function promoResult(storage: DurableObjectStorage, offer: string) {
  const link = storage.sql
    .exec<{ notify_telegram: number; notification_reason: string | null }>(
      "SELECT notify_telegram,notification_reason FROM personal_offer_links WHERE offer_id=?",
      offer,
    )
    .toArray()[0];
  if (!link?.notify_telegram) return "Уведомление не запрошено";
  const row = storage.sql
    .exec<{ outcome: string | null; reason: string | null }>(
      "SELECT outcome,reason FROM workday_notice_delivery WHERE event=?",
      `promo:${offer}`,
    )
    .toArray()[0];
  return notificationLabel(!!link.notify_telegram, row?.outcome, row?.reason ?? link.notification_reason);
}
export function promoDelivery(
  storage: DurableObjectStorage,
  context: CardContext,
  event: Notice,
  bot: string,
  now: number,
) {
  const offer = storage.sql
    .exec<{ customer: string; terms: string; currency: string; valid: number }>(
      `SELECT l.customer,p.terms,(SELECT currency FROM catalog_state WHERE id=1) AS currency,
 p.state='published' AND (p.ends_at IS NULL OR p.ends_at>?) AND (l.goal<>'next' OR NOT EXISTS(SELECT 1 FROM promo_uses u WHERE u.offer_id=p.id AND u.released_at IS NULL)) AS valid
 FROM personal_offer_links l JOIN promo_offers p ON p.id=l.offer_id WHERE p.id=?`,
      now,
      event.product_id,
    )
    .toArray()[0];
  const reason = !offer?.valid ? "предложение больше не действует" : promoAvailability(storage, offer.customer, bot);
  if (reason || !offer || offer.customer !== `telegram:${event.recipient}`) {
    storage.sql.exec(
      "UPDATE workday_notice_delivery SET reason=? WHERE event=? AND recipient=?",
      reason ?? "Доступ изменился",
      event.id,
      event.recipient,
    );
    return undefined;
  }
  const terms = JSON.parse(offer.terms) as PromoTerms;
  const benefit =
    terms.discount.type === "percent"
      ? `Скидка ${terms.discount.value / 100}%`
      : `Скидка ${formatMinor(terms.discount.value, offer.currency)}`;
  const summary = [
    `Личное предложение от магазина ${context.name}`,
    benefit,
    terms.scope.type === "all" ? "На товары без скидки" : "На выбранные товары без скидки",
    terms.minimumMinor ? `От ${formatMinor(terms.minimumMinor, offer.currency)}` : "Без минимальной суммы",
    ...(terms.discount.type === "percent" && terms.discount.capMinor
      ? [`Не больше ${formatMinor(terms.discount.capMinor, offer.currency)}`]
      : []),
    formatOfferPeriod(null, terms.throughDate, context.zone ?? defaultShopTimeZone, now).replace(/ включительно$/u, ""),
    terms.personalLimit === 1 ? "На один заказ" : "На каждый заказ",
    ...(terms.code ? [`Код: ${terms.code}`] : []),
  ];
  const url = new URL(context.buyerUrl);
  url.pathname = "/profile/offers";
  url.searchParams.set("offer", event.product_id ?? "");
  return {
    text: summary.join("\n"),
    sound: true,
    revision: 0,
    reply_markup: {
      inline_keyboard: [
        [
          { text: "Использовать", web_app: { url: url.href } },
          {
            text: "Не присылать скидки",
            callback_data: saveAction(
              storage,
              bot,
              event.recipient ?? "",
              "buyer",
              "promoOff",
              event.product_id ?? "",
              0,
              {},
              now,
            ),
          },
        ],
      ],
    },
  };
}
