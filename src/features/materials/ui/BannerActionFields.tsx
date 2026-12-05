import { ChevronRight } from "lucide-react";
import type { MaterialDraft } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { ListItem } from "../../../ui/ListItem";
import { SelectField } from "../../../ui/SelectField";
export function BannerActionFields({
  draft,
  patch,
  targetName,
  targetReason,
  onTarget,
  error,
}: {
  draft: MaterialDraft;
  patch: (p: Partial<MaterialDraft>) => void;
  targetName: string;
  targetReason: string;
  onTarget: () => void;
  error?: { field?: string; message?: string };
}) {
  return (
    <>
      <fieldset
        name="targetId"
        tabIndex={-1}
        aria-invalid={error?.field === "targetId"}
        aria-describedby={error?.field === "targetId" ? "material-target-error" : undefined}
      >
        <Card>
          <label htmlFor="action" className="block text-label">
            При нажатии
          </label>
          <SelectField
            id="action"
            value={draft.action}
            onChange={(e) => patch({ action: e.target.value as MaterialDraft["action"], targetId: null })}
          >
            <option value="none">Без перехода</option>
            <option value="product">Открыть товар</option>
            <option value="collection">Открыть подборку</option>
          </SelectField>
          {draft.action !== "none" && (
            <>
              <ListItem
                title={draft.action === "product" ? "Товар" : "Подборка"}
                subtitle={
                  draft.targetId ? `${draft.action === "product" ? "Товар" : "Подборка"} · ${targetName}` : undefined
                }
                value={
                  draft.targetId ? (
                    <ChevronRight size={18} />
                  ) : draft.action === "product" ? (
                    "Выберите товар"
                  ) : (
                    "Выберите подборку"
                  )
                }
                onClick={onTarget}
              />
              {draft.targetId && targetReason && <p className="text-small text-muted-foreground">{targetReason}</p>}
            </>
          )}
          {error?.field === "targetId" && (
            <p role="alert" id="material-target-error" className="text-small text-status-danger-foreground">
              {error.message}
            </p>
          )}
        </Card>
      </fieldset>
      <Card>
        <label htmlFor="material-end-date" className="block text-label">
          Убрать после
        </label>
        <input
          id="material-end-date"
          name="endDate"
          type="date"
          className="min-h-11 w-full rounded-pill bg-input px-4 py-2"
          value={draft.endDate ?? ""}
          onChange={(e) => patch({ endDate: e.target.value || null })}
          aria-invalid={error?.field === "endDate"}
          aria-describedby="material-date-hint"
        />
        <p
          id="material-date-hint"
          className={`text-small ${error?.field === "endDate" ? "text-status-danger-foreground" : "text-muted-foreground"}`}
        >
          {error?.field === "endDate" ? error.message : "Необязательно · показывать до конца дня"}
        </p>
        {draft.endDate && (
          <Button variant="ghost" onClick={() => patch({ endDate: null })}>
            Убрать дату
          </Button>
        )}
      </Card>
    </>
  );
}
