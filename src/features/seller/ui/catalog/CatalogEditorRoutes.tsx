import { useState } from "react";
import { QueryBoundary } from "../../../../app/shell/QueryBoundary";
import type { SellerGroupKind } from "../../../../shared/contracts/seller-catalog";
import { errorKind } from "../../../../shared/http-error";
import { EmptyState } from "../../../../ui/EmptyState";
import { useCatalogGroups, useCatalogProduct } from "../../catalog-api";
import type { CatalogFrame } from "./CatalogEditorFrame";
import { GroupEditor } from "./GroupEditor";
import { ProductEditor } from "./ProductEditor";

type EditorRoute = { store: string; id: string; canWrite: boolean; storefront: string; frame: CatalogFrame };
export function ProductRoute({ id, frame, ...props }: EditorRoute & { currency: string; promoZone?: string }) {
  const query = useCatalogProduct(props.store, id === "new" ? undefined : id);
  // An editor takes its draft and revision from its first snapshot.
  const [needsRefresh] = useState(query.isStale);
  if (id === "new") return <ProductEditor {...props} frame={frame} />;
  if (
    query.data &&
    (!query.isError || errorKind(query.error) === "retry") &&
    (!needsRefresh || query.isFetchedAfterMount)
  )
    return (
      <ProductEditor
        {...props}
        frame={frame}
        initial={query.data}
        reload={async () => {
          const result = await query.refetch();
          return result.isSuccess ? result.data : undefined;
        }}
      />
    );
  return frame(
    <QueryBoundary query={{ ...query, data: undefined, isPending: !query.isError }} template="form">
      {() => null}
    </QueryBoundary>,
  );
}
export function GroupRoute({
  id,
  frame,
  kind,
  showcase,
  ...props
}: EditorRoute & { kind: SellerGroupKind; showcase?: boolean }) {
  const query = useCatalogGroups(props.store, kind);
  if (!query.data || (query.isError && errorKind(query.error) !== "retry"))
    return frame(
      <QueryBoundary query={query} template="form">
        {() => null}
      </QueryBoundary>,
    );
  const group = query.data.groups.find((row) => row.id === id);
  if (id !== "new" && !group)
    return frame(<EmptyState title={kind === "categories" ? "Категория не найдена" : "Бренд не найден"} />);
  return (
    <GroupEditor
      {...props}
      showcase={showcase}
      kind={kind}
      frame={frame}
      initial={group}
      groups={query.data.groups}
      reload={async () => (await query.refetch()).isSuccess}
    />
  );
}
