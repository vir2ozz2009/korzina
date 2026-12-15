import type { CashbackProgram } from "../../../../shared/contracts/cashback";
import type { SellerFavoriteProgram } from "../../../../shared/contracts/favorite-product";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import type { ProgramKey } from "./mechanics";
import type { FriendsPage, Programs, RegularPage } from "./r7-data";
export function programView<K extends ProgramKey>(key: K, data: Programs[K] | undefined, currency: string) {
  if (!data) return;
  if (key === "cashback") {
    const p = data as CashbackProgram,
      t = p.published ?? p.draft;
    return {
      on: p.status === "active",
      configured: !!p.published,
      version: p.revision,
      rate: t?.rateBps ?? 300,
      sentence: `Вернём ${fromBasisPoints(t?.rateBps ?? 300)}% кэшбэком`,
      label: `Вернём ${fromBasisPoints(t?.rateBps ?? 300)}% · списание до ${fromBasisPoints(t?.limitBps ?? 3000)}%`,
      condition: `Списание — до ${fromBasisPoints(t?.limitBps ?? 3000)}% стоимости товаров`,
    };
  }
  if (key === "favorite") {
    const p = data as SellerFavoriteProgram,
      t = p.published ?? p.draft;
    return {
      on: p.status === "active",
      configured: !!p.published,
      version: p.revision,
      rate: t?.rateBps ?? 1500,
      sentence: `Скидка ${fromBasisPoints(t?.rateBps ?? 1500)}% на любимый товар`,
      label: `Скидка ${fromBasisPoints(t?.rateBps ?? 1500)}% на любимый товар`,
      condition: [
        t?.assortment?.mode === "selected" ? "Выбранные товары" : "Все товары",
        t?.startMode === "next-day" ? "со следующего дня" : "сразу",
        t?.durationDays ? `${t.durationDays} дней` : "без срока",
        `менять раз в ${t?.changeDays ?? 7} дней`,
      ].join(" · "),
    };
  }
  if (key === "regular") {
    const p = (data as RegularPage).program;
    return {
      on: p.active,
      configured: p.version > 0,
      version: p.version,
      rate: p.version ? p.rateBps : 500,
      sentence: p.rateBps
        ? `Скидка ${fromBasisPoints(p.rateBps)}% на регулярные заказы`
        : "Напомним о регулярном заказе",
      label: p.rateBps ? `Скидка ${fromBasisPoints(p.rateBps)}% на регулярные заказы` : "Напомним о регулярном заказе",
      condition: "Напомним перед следующим заказом",
    };
  }
  const p = (data as FriendsPage).program;
  return {
    on: p.active,
    configured: !!p.terms,
    version: p.version,
    rate: 0,
    sentence: p.terms
      ? `Другу скидка ${formatMinor(p.terms.discountMinor, currency)}, вам — ${formatMinor(p.terms.rewardMinor, currency)} после его покупки`
      : "Скидка другу и тому, кто пригласил",
    label: p.terms
      ? `Другу ${formatMinor(p.terms.discountMinor, currency)}, вам — ${formatMinor(p.terms.rewardMinor, currency)}`
      : "Скидка другу и тому, кто пригласил",
    condition: "Награда после первой покупки друга",
  };
}
export const consequences: Record<ProgramKey, string> = {
  cashback: "Начисление и списание остановятся. Накопленный кэшбэк сохранится.",
  favorite: "Скидка перестанет действовать. Выбор покупателей сохранится.",
  regular: "Новые напоминания и скидки остановятся. Регулярные заказы покупателей сохранятся.",
  friends: "Новые приглашения остановятся. Выданные предложения и обещанные награды сохранятся.",
};
export function switchInput(
  key: ProgramKey,
  view: NonNullable<ReturnType<typeof programView>>,
  data: Programs[ProgramKey],
  on: boolean,
) {
  if (key === "regular")
    return { expectedVersion: view.version, active: on, rateBps: (data as RegularPage).program.rateBps };
  return {
    action: key === "favorite" ? (on ? "enable" : "disable") : on ? "resume" : "pause",
    [key === "friends" ? "expectedVersion" : "expectedRevision"]: view.version,
  };
}
