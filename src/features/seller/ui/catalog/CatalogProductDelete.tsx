import { Suspense, useState } from "react";
import { Sheet } from "../../../../ui/Sheet";
import { type BulkResult, useCatalogCommand } from "../../catalog-api";
import { ProductMaterialDeleteStep } from "./material-delete-entry";
export function CatalogProductDelete({
  store,
  id,
  revision,
  onCancel,
  onDeleted,
}: {
  store: string;
  id: string;
  revision: number;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const command = useCatalogCommand<BulkResult>(store),
    [refresh, setRefresh] = useState(0);
  return (
    <Sheet
      open
      title="Удалить товар?"
      description="Товар исчезнет из каталога и витрины. Оформленные заказы сохранятся."
      onOpenChange={(v) => {
        if (!v && !command.isPending) onCancel();
      }}
    >
      {command.error && <p role="alert">{command.error.message}</p>}
      <Suspense fallback={null}>
        <ProductMaterialDeleteStep
          store={store}
          ids={[id]}
          busy={command.isPending}
          refresh={refresh}
          onCancel={onCancel}
          onConfirm={(versions) =>
            command.mutate(
              {
                path: "/bulk",
                input: { products: [{ id, revision }], action: { kind: "delete" }, linksVersions: versions },
              },
              {
                onSuccess: (data) => {
                  if (data.failed.length) onCancel();
                  else onDeleted();
                },
                onError: () => setRefresh((n) => n + 1),
              },
            )
          }
        />
      </Suspense>
    </Sheet>
  );
}
