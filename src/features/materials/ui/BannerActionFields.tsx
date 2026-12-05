import { ChevronRight } from "lucide-react";
import type { MaterialDraft } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { ListItem } from "../../../ui/ListItem";
import { SelectField } from "../../../ui/SelectField";
export function BannerActionFields({
  draft,
  patch,
  targetName,
  targetReason,
  onTarget,
}: {
  draft: MaterialDraft;
  patch: (p: Partial<MaterialDraft>) => void;
  targetName: string;
  targetReason: string;
  onTarget: () => void;
}) {
  return (
    <>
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
              subtitle={draft.targetId ? targetName : undefined}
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
      </Card>
      <Card>
        <Input
          id="date"
          label="Убрать после"
          type="date"
          value={draft.endDate ?? ""}
          onChange={(e) => patch({ endDate: e.target.value || null })}
          hint="Необязательно · показывать до конца дня"
        />
        {draft.endDate && (
          <Button variant="ghost" onClick={() => patch({ endDate: null })}>
            Убрать дату
          </Button>
        )}
      </Card>
    </>
  );
}
