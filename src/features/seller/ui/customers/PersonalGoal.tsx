import { useState } from "react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { currencyUnit, fromBasisPoints, minorInput } from "../../../../shared/money";
import { Chip } from "../../../../ui/Chip";
export function PersonalGoal({
  goal,
  setGoal,
  setKind,
  setPeriod,
  setDiscountType,
  discountType,
  setValue,
  setCap,
  batch,
  kind,
  currency,
}: {
  goal: "next" | "permanent";
  setGoal: (value: "next" | "permanent") => void;
  setKind: (value: "automatic" | "code") => void;
  setPeriod: (value: string) => void;
  setDiscountType: (value: "percent" | "fixed") => void;
  discountType: "percent" | "fixed";
  setValue: (value: string) => void;
  setCap: (value: string) => void;
  batch: boolean;
  kind: "automatic" | "code";
  currency?: string;
}) {
  return (
    <>
      <div className="space-y-2">
        <h2 className="text-title-3">Применений</h2>
        <div className="flex flex-wrap gap-2">
          <Chip
            selected={goal === "next"}
            onClick={() => {
              if (goal !== "next") {
                setGoal("next");
                setPeriod("7");
              }
            }}
          >
            Один раз
          </Chip>
          {!batch && (
            <Chip
              selected={goal === "permanent"}
              disabled={kind === "code"}
              onClick={() => {
                setGoal("permanent");
                setKind("automatic");
                setPeriod("none");
                if (discountType === "fixed") setValue("");
                setDiscountType("percent");
                setCap("");
              }}
            >
              На каждый заказ
            </Chip>
          )}
        </div>
        <p className="text-small text-muted-foreground">
          {batch
            ? "Разовая автоматическая скидка для каждого покупателя"
            : kind === "code"
              ? "Личный промокод действует один раз"
              : "Скидка на каждый подходящий заказ"}
        </p>
      </div>
      <div className="space-y-2">
        <h2 className="text-title-3">Скидка</h2>
        <div className="flex gap-2">
          <Chip
            selected={discountType === "percent"}
            onClick={() => {
              if (discountType !== "percent") {
                setDiscountType("percent");
                setValue("");
                setCap("");
              }
            }}
          >
            %
          </Chip>
          {goal === "next" && (
            <Chip
              selected={discountType === "fixed"}
              onClick={() => {
                if (discountType !== "fixed") {
                  setDiscountType("fixed");
                  setValue("");
                  setCap("");
                }
              }}
            >
              {currency ? currencyUnit(currency) : "Сумма"}
            </Chip>
          )}
        </div>
      </div>
    </>
  );
}

export function useOfferBasics(initial?: { goal: "next" | "permanent"; terms: PromoTerms; currency: string }) {
  const [value, setValue] = useState(() =>
    initial
      ? initial.terms.discount.type === "percent"
        ? String(fromBasisPoints(initial.terms.discount.value))
        : minorInput(initial.terms.discount.value, initial.currency)
      : "",
  );
  const [goal, setGoal] = useState<"next" | "permanent">(initial?.goal ?? "next");
  const [kind, setKind] = useState<"automatic" | "code">(initial?.terms.kind ?? "automatic");
  return { value, setValue, goal, setGoal, kind, setKind };
}
