import { ApiError } from "../../src/shared/errors";
export async function seedShopDemo(storage: DurableObjectStorage, appEnv: string, shopId: string) {
  if (appEnv === "production") throw new ApiError("FORBIDDEN", "Сидирование недоступно");
  const { seedCatalog } = await import("../modules/catalog/seed");
  seedCatalog(storage);
  if (appEnv === "demo" || appEnv === "preview") {
    const { promoTrainingShop, seedPromoTraining } = await import("../modules/promo/training");
    if (shopId === promoTrainingShop) seedPromoTraining(storage);
  }
  if (appEnv === "preview" && shopId === "korzina-demo-test2") {
    const { seedPreviewPromos } = await import("../modules/promo/preview");
    seedPreviewPromos(storage);
  }
}
