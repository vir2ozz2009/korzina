export function PersonalGoal({
  goal,
  setGoal,
  setKind,
  setPeriod,
  setDiscountType,
  discountType,
  setValue,
  batch,
  kind,
}: {
  goal: "next" | "permanent";
  setGoal: (value: "next" | "permanent") => void;
  setKind: (value: "automatic" | "code") => void;
  setPeriod: (value: string) => void;
  setDiscountType: (value: "percent" | "fixed") => void;
  discountType: "percent" | "fixed";
  setValue: (value: string) => void;
  batch: boolean;
  kind: "automatic" | "code";
}) {
  return (
    <>
      <label className="block">
        Цель{" "}
        <select
          className="w-full min-h-11"
          value={goal}
          onChange={(event) => {
            const next = event.target.value as typeof goal;
            setGoal(next);
            if (next === "permanent") {
              setKind("automatic");
              setPeriod("none");
              if (discountType === "fixed") setValue("");
              setDiscountType("percent");
            } else setPeriod("7");
          }}
        >
          <option value="next">Один раз</option>
          {!batch && (
            <option value="permanent" disabled={kind === "code"}>
              На каждый заказ
            </option>
          )}
        </select>
      </label>
      {kind === "code" && <p>Личный промокод действует один раз</p>}
      {goal === "permanent" && <p>Скидка на каждый подходящий заказ</p>}
      {goal === "next" && (
        <label className="block">
          Вид скидки{" "}
          <select
            className="w-full min-h-11"
            value={discountType}
            onChange={(event) => {
              setDiscountType(event.target.value as typeof discountType);
              setValue("");
            }}
          >
            <option value="percent">Процент</option>
            <option value="fixed">Сумма</option>
          </select>
        </label>
      )}
    </>
  );
}
