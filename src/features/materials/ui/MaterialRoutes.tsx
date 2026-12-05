import { useState } from "react";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import type { MaterialKind } from "../../../shared/contracts/materials";
import type { CatalogFrame } from "../../seller";
import { useCatalogNav } from "../../seller";
import { useSellerMaterial } from "../seller-api";
import { MaterialEditor } from "./MaterialEditor";
import { MaterialList } from "./MaterialList";
export function MaterialRoutes({
  store,
  account,
  kind,
  id,
  frame,
  storefront,
}: {
  store: string;
  account: string;
  kind: MaterialKind;
  id?: string;
  frame: CatalogFrame;
  storefront: string;
}) {
  const query = useSellerMaterial(store, kind, id === "new" ? undefined : id);
  const nav = useCatalogNav(store);
  const [generation, setGeneration] = useState(0);
  const open = (id: string) => nav.open(`/seller/${kind}/${encodeURIComponent(id)}`);
  const collectionId = nav.params.get("collection") ?? undefined;
  if (!id) return frame(<MaterialList store={store} account={account} kind={kind} open={open} />);
  if (id !== "new" && (!query.data || query.isError))
    return frame(
      <QueryBoundary query={query} template="form">
        {() => null}
      </QueryBoundary>,
    );
  return (
    <MaterialEditor
      key={`${id}:${generation}`}
      store={store}
      account={account}
      kind={kind}
      initial={query.data}
      frame={frame}
      storefront={storefront}
      collectionId={collectionId}
      onSaved={() => nav.returnTo(`/seller/${kind}`)}
      onCancel={() => nav.returnTo(`/seller/${kind}`)}
      onNewBanner={(id) => nav.open("/seller/banners/new", { collection: id }, false, true)}
      onRefresh={() => void query.refetch().then(() => setGeneration((n) => n + 1))}
    />
  );
}
