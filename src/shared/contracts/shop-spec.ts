import { z } from "zod";
import { catalogSpec } from "./catalog-spec.ts";
import { favoriteProductDraft } from "./favorite-product.ts";
import { homeSections } from "./home-sections.ts";
import { materialsSpec } from "./materials.ts";
import { mediaSpec } from "./media.ts";
import { promoTerms } from "./promo.ts";
import { referralTerms } from "./referrals.ts";
import { saveReceivingHours, saveReceivingSettings } from "./seller-receiving.ts";

export const shopSpec = z.object({
  homeSections: homeSections
    .optional()
    .describe("Показ лент категорий и подборок только на главной; без значения обе включены"),
  reviews: z
    .object({ enabled: z.boolean(), comments: z.boolean() })
    .optional()
    .describe(
      "Отзывы: настройки доступности и показа комментариев. При копии магазина начать с отзывами выключено, комментариями включено; отзывы, ответы и авторов не переносить.",
    ),
  media: z
    .array(mediaSpec)
    .describe(
      "Фото и файлы магазина; broadcast — фото рассылки. История, аудитория, ключи и задания рассылок не импортируются и не копируются",
    ),
  materials: materialsSpec.optional(),
  catalog: catalogSpec.describe(
    "Каталог товаров, фасовок, категорий и брендов; порядок массива products задаёт общий порядок витрины",
  ),
  promotions: z
    .array(
      z.object({
        key: z
          .string()
          .min(1)
          .describe("Стабильный id предложения; auto-delivery — единственная автоматическая доставка"),
        terms: promoTerms.describe(
          "Условия акции; delivery=true означает бесплатную доставку, kind=code требует непустой код",
        ),
      }),
    )
    .optional()
    .describe(
      "Предложения Продвижения. Базовый тариф хранится отдельно в настройках получения; порог и срок доставки — в одной записи акции",
    ),
  favoriteProduct: favoriteProductDraft
    .optional()
    .describe(
      "Неопубликованные условия любимого товара. При копии перепривязать productId; не переносить выборы и покупки.",
    ),
  referrals: referralTerms
    .optional()
    .describe(
      "Две суммы программы приглашений в minor. Настройка магазина; не переносить ссылки, участников и выдачи при копировании. Включение — штатной командой продавца.",
    ),
  receiving: saveReceivingSettings
    .omit({ expectedRevision: true })
    .optional()
    .describe(
      "Получение: доставка любому адресу с одним тарифом free/fixed/after_order и получателем shop/courier, самовывоз, обязательные детали и минимум. Старые зоны сохраняются только для совместимого чтения",
    ),
  receivingHours: saveReceivingHours
    .omit({ expectedRevision: true })
    .optional()
    .describe(
      "Часы получения заказов: общие часы delivery, необязательные отдельные часы pickup и даты закрытия closedDates",
    ),
});
