import { useState } from "react";
import { Button } from "../../../../ui/Button";
import { Section } from "../SellerSections";
export function CatalogConflict({ busy, refresh }: { busy: boolean; refresh: () => void | Promise<void> }) {
  const [loading, setLoading] = useState(false);
  return (
    <Section>
      <h2 className="text-title-3">Данные изменились</h2>
      <p className="text-meta text-muted-foreground">
        Ваши правки сохранены в форме. Сверьте их с актуальными данными.
      </p>
      <Button
        variant="secondary"
        loading={loading}
        disabled={busy || loading}
        onClick={async () => {
          setLoading(true);
          try {
            await refresh();
          } finally {
            setLoading(false);
          }
        }}
      >
        Обновить
      </Button>
    </Section>
  );
}
