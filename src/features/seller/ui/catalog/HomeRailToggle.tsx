import type { HomeSections } from "../../../../shared/contracts/home-sections";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Switch } from "../../../../ui/Switch";
import { useHomeSections, useHomeSectionsCommand } from "../../home-sections-api";

export function HomeRailToggle({ store, section }: { store: string; section: keyof HomeSections }) {
  const query = useHomeSections(store);
  const command = useHomeSectionsCommand(store);
  const data = query.data;
  return (
    <Card className={`home-rail-toggle ${section}-home-toggle`}>
      <Switch
        label="Показывать на главной"
        checked={data?.sections[section] ?? true}
        disabled={!data || query.isError || command.isPending}
        onChange={(event) => {
          if (data) command.save({ ...data.sections, [section]: event.target.checked }, data.revision);
        }}
      />
      {(command.error || query.error) && (
        <p role="alert" className="text-small text-muted-foreground">
          Не удалось сохранить
        </p>
      )}
      {(command.error || query.error) && (
        <Button
          variant="secondary"
          disabled={command.isPending || query.isFetching}
          onClick={() => (command.isError ? command.retry() : void query.refetch())}
        >
          Повторить
        </Button>
      )}
    </Card>
  );
}
