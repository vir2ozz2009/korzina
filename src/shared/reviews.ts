import type { Rating, ReviewSettings } from "./contracts/reviews";
import { ratingNumber } from "./rating";
export const codePoints = (s: string) => Array.from(s).length;
export const reviewStatus = (settings: ReviewSettings, comment: string, hidden: boolean) =>
  !settings.enabled
    ? "Отзывы выключены магазином"
    : !comment
      ? "Оценка учтена"
      : !settings.comments || hidden
        ? "Комментарий увидит только магазин"
        : "Комментарий опубликован";

export function ratingLabel(rating: Rating) {
  if (!rating.enabled) return "";
  const n = rating.count,
    ending =
      n % 100 >= 11 && n % 100 <= 14
        ? "оценок"
        : n % 10 === 1
          ? "оценка"
          : n % 10 >= 2 && n % 10 <= 4
            ? "оценки"
            : "оценок";
  return n && rating.average !== null ? `${ratingNumber(rating.average)} · ${n} ${ending}` : "Пока нет оценок";
}
