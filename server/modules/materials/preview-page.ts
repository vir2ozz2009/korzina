import type { CatalogListInput } from "../../../src/shared/contracts/catalog-list";
import type { MaterialDraft } from "../../../src/shared/contracts/materials";
import { ApiError } from "../../../src/shared/errors";
import type { ShopEnv } from "../../shop/env";
import { readPage } from "../catalog/page";
import { readSelection } from "../catalog/selection";
import { readDocument, readLive } from "../catalog/service";

export async function previewCollectionPage(env: ShopEnv["Bindings"], draft: MaterialDraft, input: CatalogListInput) {
  // The DO and products permission have already fixed the shop; missing IDs are never disclosed.
  const existing = env.storage.sql
    .exec<{ id: string }>(
      "SELECT id FROM products WHERE id IN (SELECT value FROM json_each(?))",
      JSON.stringify(draft.products),
    )
    .toArray();
  if (existing.length !== draft.products.length)
    throw new ApiError("VERSION_CONFLICT", "Состав изменился. Обновите запись");
  const scoped = { ...input, scope: "collection:preview" as const };
  return readPage(
    scoped,
    async (p) => readDocument(env.storage, p, env.shop.id, undefined, env.media.MEDIA_PUBLIC_URL),
    async (ids) => readLive(env.storage, ids, false, env.features.promotions),
    async (p) => readSelection(env.storage, p, draft.products),
  );
}
