export function PersonalMethod({
  kind,
  setKind,
  goal,
  setGoal,
  setPeriod,
  batch,
}: {
  kind: "automatic" | "code";
  setKind: (value: "automatic" | "code") => void;
  goal: "next" | "permanent";
  setGoal: (value: "next" | "permanent") => void;
  setPeriod: (value: string) => void;
  batch: boolean;
}) {
  return (
    <label className="block">
      Способ{" "}
      <select
        className="w-full min-h-11"
        value={kind}
        onChange={(event) => {
          const next = event.target.value as typeof kind;
          setKind(next);
          if (next === "code" && goal === "permanent") {
            setGoal("next");
            setPeriod("7");
          }
        }}
      >
        <option value="automatic">Автоматически</option>
        {!batch && <option value="code">Промокод</option>}
      </select>
    </label>
  );
}
