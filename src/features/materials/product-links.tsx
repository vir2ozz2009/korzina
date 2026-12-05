import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { materialLinksMessage } from "../../shared/material-links";
import { Button } from "../../ui/Button";
import type { Links } from "./request";
export function useProductMaterialLinks(store: string, ids: string[], enabled = true) {
  const query = useQuery({
    queryKey: ["materials", store, "product-links", ids],
    enabled,
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (await import("./request")).materialRequest<Record<string, Links>>(
        store,
        `/links?ids=${encodeURIComponent(ids.join(","))}`,
        { signal },
      ),
  });
  const versions = Object.fromEntries(Object.entries(query.data ?? {}).map(([id, value]) => [id, value.linksVersion]));
  const links = Object.values(query.data ?? {})
    .flatMap((value) => value.links)
    .filter((link, i, all) => all.findIndex((l) => l.id === link.id) === i);
  return { ...query, versions, links };
}
export function ProductMaterialWarning({ links }: { links: { title: string }[] }) {
  return links.length ? (
    <p className="text-small text-muted-foreground">
      {materialLinksMessage("product", links.length)}: {links.map((l) => l.title).join(", ")}
    </p>
  ) : null;
}
export function ProductMaterialDeleteStep({
  store,
  ids,
  busy,
  onConfirm,
  onCancel,
  refresh = 0,
}: {
  store: string;
  ids: string[];
  busy: boolean;
  onConfirm: (versions: Record<string, string>) => void;
  onCancel: () => void;
  refresh?: number;
}) {
  const query = useProductMaterialLinks(store, ids, true);
  useEffect(() => {
    if (refresh) void query.refetch();
  }, [refresh, query.refetch]);
  return (
    <>
      <ProductMaterialWarning links={query.links} />
      {query.isError && (
        <p role="alert">
          Не удалось загрузить связи.{" "}
          <Button variant="ghost" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Отмена
        </Button>
        <Button loading={busy} disabled={!query.data || query.isError} onClick={() => onConfirm(query.versions)}>
          Удалить
        </Button>
      </div>
    </>
  );
}
