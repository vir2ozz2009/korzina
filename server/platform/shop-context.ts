import { type ShopContext, shopContextContract } from "../../src/shared/contracts/shop-context";
import { ApiError } from "../../src/shared/errors";
import { publicMediaOrigin } from "../modules/media/public-origin";
import { forwardToShop } from "../shop/forward";
import { applyDemoSeed } from "./demo-seed";
import { readFeatureSnapshot } from "./features";
import { resolveShop } from "./resolve-shop";

const CONTEXT_TTL = 30_000;

// Only completed public snapshots survive across requests. Never cache sessions or permissions.
export class ShopContextCache {
  private readonly entries = new Map<string, { value: ShopContext; expires: number }>();

  constructor(private readonly now = () => Date.now()) {}

  invalidate(shopId: string) {
    this.entries.delete(shopId);
  }

  async read(
    request: Request,
    env: Pick<Env, "PLATFORM"> & Partial<Pick<Env, "APP_ENV" | "MEDIA_PUBLIC_URL">>,
    fresh = false,
    refreshSettings = false,
    includeReceiving = false,
  ): Promise<ShopContext> {
    const started = this.now();
    const shop = await resolveShop(request, env.PLATFORM, env.APP_ENV, fresh);
    if (!shop) throw new ApiError("SHOP_NOT_FOUND", "Магазин не найден");
    const adminSettings =
      shop.country && shop.timeZone
        ? shopContextContract.shape.adminSettings.parse({
            name: shop.name,
            country: shop.country,
            currency: shop.currency,
            timeZone: shop.timeZone,
            theme: shop.theme ? JSON.parse(shop.theme) : undefined,
          })
        : undefined;
    const mediaOrigin =
      env.MEDIA_PUBLIC_URL === undefined ? undefined : publicMediaOrigin(request, env.MEDIA_PUBLIC_URL);
    const hit = this.entries.get(shop.id);
    const usable =
      hit && hit.expires > this.now() && JSON.stringify(hit.value.adminSettings) === JSON.stringify(adminSettings);
    if (usable && !refreshSettings && !includeReceiving) return { ...hit.value, status: shop.status, mediaOrigin };
    if (!usable) {
      this.entries.delete(shop.id);
      await applyDemoSeed(env.PLATFORM, env.APP_ENV, shop.id);
    }
    const featureSnapshot = usable
      ? { features: hit.value.features, favoriteProductReset: hit.value.favoriteProductReset }
      : await readFeatureSnapshot(env.PLATFORM, shop.id);
    const response = await forwardToShop(
      {
        req: {
          raw: new Request(includeReceiving ? "https://internal/api/shop?receiving=1" : "https://internal/api/shop"),
        },
      },
      { ...shop, ...featureSnapshot, adminSettings },
    );
    if (!response.ok) throw new ApiError("INTERNAL", "Не удалось загрузить оформление магазина");
    const settings = shopContextContract.parse(await response.json());
    const value = shopContextContract.parse({
      ...shop,
      name: settings.name,
      profile: settings.profile,
      orderBanners: settings.orderBanners,
      timeZone: settings.timeZone,
      theme: settings.theme,
      ...featureSnapshot,
      favoriteProductPublished: settings.favoriteProductPublished,
      adminSettings,
      mediaOrigin,
    });
    if (this.entries.size >= 500) this.entries.delete(this.entries.keys().next().value as string);
    this.entries.set(shop.id, { value, expires: usable ? hit.expires : started + CONTEXT_TTL });
    return includeReceiving && settings.receiving ? { ...value, receiving: settings.receiving } : value;
  }
}

export const shopContexts = new ShopContextCache();
