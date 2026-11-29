import { Chip } from "../../../../ui/Chip";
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
    <div className="space-y-2">
      <h2 className="text-title-3">Как применяется</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={kind === "automatic"} onClick={() => setKind("automatic")}>
          Автоматически
        </Chip>
        {!batch && (
          <Chip
            selected={kind === "code"}
            onClick={() => {
              setKind("code");
              if (goal === "permanent") {
                setGoal("next");
                setPeriod("7");
              }
            }}
          >
            Промокод
          </Chip>
        )}
      </div>
    </div>
  );
}
