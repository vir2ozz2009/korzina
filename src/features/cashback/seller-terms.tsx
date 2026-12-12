import type { CashbackProgram, CashbackTerms } from "../../shared/contracts/cashback";
import { fromBasisPoints, toBasisPoints } from "../../shared/money";
import { StatusPill } from "../../ui/StatusPill";

export const percentMessage = "Укажите процент больше 0 и не больше 100";
export function parsePercent(value: string) {
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/u.test(value.trim())) return undefined;
  const amount = toBasisPoints(value.trim());
  return amount >= 1 && amount <= 10000 ? amount : undefined;
}
export function editableTerms(program: CashbackProgram) {
  const terms = program.draft ?? program.published;
  return {
    rate: terms ? String(fromBasisPoints(terms.rateBps)) : "",
    limit: terms ? String(fromBasisPoints(terms.limitBps)) : "",
  };
}
export function ProgramStatus({ program }: { program: CashbackProgram }) {
  return (
    <StatusPill tone={program.status === "active" ? "success" : "neutral"}>
      {program.status === "active" ? "Действует" : program.status === "paused" ? "Не действует" : "Черновик"}
    </StatusPill>
  );
}
export function programCaption(program: CashbackProgram) {
  return program.status === "draft"
    ? "Не действует · ещё не опубликован"
    : program.status === "paused"
      ? "На паузе · кэшбэк покупателей сохранён"
      : "Новые покупки участвуют в программе";
}
export function TermsSummary({ terms }: { terms: CashbackTerms }) {
  return (
    <>
      <p>
        Начислять: {fromBasisPoints(terms.rateBps)}% · можно списать до {fromBasisPoints(terms.limitBps)}%.
      </p>
      <ProgramConditions />
    </>
  );
}
export function ProgramConditions() {
  return (
    <div className="space-y-2 text-body text-foreground-body">
      <p>Кэшбэк не сгорает и действует только в этом магазине.</p>
      <p>Начисляется после выполнения и полной оплаты заказа. Доставка не участвует.</p>
      <p>Списание — от суммы товаров после скидок, без нового начисления.</p>
    </div>
  );
}
