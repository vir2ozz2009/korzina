import { Button } from "../../../../ui/Button";
import { Section } from "../SellerSections";
export function CatalogConflict({ busy, refresh }: { busy: boolean; refresh: () => void }) {
  return (
    <Section>
      <h2 className="text-title-3">Данные изменились</h2>
      <p className="text-meta text-muted-foreground">
        Ваши правки сохранены в форме. Сверьте их с актуальными данными.
      </p>
      <Button variant="secondary" disabled={busy} onClick={refresh}>
        Обновить
      </Button>
    </Section>
  );
}
