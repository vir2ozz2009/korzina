import { Link, Outlet, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Share2 } from "lucide-react";
import { useState } from "react";
import { Header } from "../../../app/shell/Header";
import { useToast } from "../../../app/shell/ToastProvider";
import { ProductTemplate } from "../../../app/templates/ProductTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import { selectOffer } from "../../../shared/catalog/offer";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { AddToCart } from "../../../ui/AddToCart";
import { Button } from "../../../ui/Button";
import { Chip } from "../../../ui/Chip";
import { Gallery } from "../../../ui/Gallery";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
import { ProductTile } from "../../../ui/ProductTile";
import { useAddPromoItems, useCart } from "../../cart";
import { favoriteOffer, ProductFavorite } from "../../favorite-product";
import { FavoriteButton } from "../../favorites";
import { useProduct } from "../product-api";
import { ProductGroupOffers } from "./ProductGroupOffers";
import { toTiles } from "./toTiles";
import { VariantsSheet } from "./VariantsSheet";

export function ProductScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useProduct(id);
  const cart = useCart();
  const navigate = useNavigate();
  const toast = useToast();
  const addPromoItems = useAddPromoItems(toast);
  const { variant: preferred } = useSearch({ from: "/p/$id" });
  const [variantSheet, setVariantSheet] = useState<string>();
  const data = query.data;
  const offer = data ? selectOffer(data.variants, cart.query.data?.lines ?? [], id) : undefined;
  const variant = data?.variants.find((item) => item.id === preferred) ?? offer?.variant;
  const favorite = favoriteOffer(cart.favoritePrices, id, variant?.id ?? "");
  const value = cart.query.data?.lines.find((line) => line.variantId === variant?.id)?.quantity ?? 0;
  const name = data?.name ?? "Товар";
  const unavailable = query.error instanceof HttpError && query.error.status === 404;
  const title = data ? "Korzina" : name;
  const details = data?.description.trim();
  const hasDetails = details || data?.ingredients?.trim() || data?.storageNotes?.trim();
  const selectedPhoto = variant?.photoId ? data?.images.findIndex((image) => image.id === variant.photoId) : undefined;
  const share = async () => {
    const url = new URL(`/p/${encodeURIComponent(id)}`, window.location.origin);
    const shop = new URLSearchParams(window.location.search).get("shop");
    if (shop) url.searchParams.set("shop", shop);
    const telegram = window.Telegram?.WebApp as { openTelegramLink?: (url: string) => void } | undefined;
    if (telegram?.openTelegramLink) {
      const shareUrl = new URL("https://t.me/share/url");
      shareUrl.searchParams.set("url", url.href);
      telegram.openTelegramLink(shareUrl.href);
      return;
    }
    try {
      if (navigator.share) await navigator.share({ title: name, url: url.href });
      else {
        await navigator.clipboard.writeText(url.href);
        toast("Ссылка скопирована");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast("Не удалось поделиться ссылкой");
    }
  };
  const related = data
    ? toTiles({
        products: storefrontProducts(data.recommendations.items, data.recommendations.offers),
        currency: data.currency,
        cart,
        choose: setVariantSheet,
      })
    : [];
  const change = (quantity: number) => {
    if (!variant || !data) return;
    cart.change(
      {
        variantId: variant.id,
        productId: id,
        name,
        unit: variant.name,
        quantity: value,
        priceMinor: variant.priceMinor,
        stock: variant.stock,
        available: variant.available,
      },
      quantity,
      data.currency,
    );
  };
  return (
    <>
      <ProductTemplate
        title={title}
        header={
          <Header
            title={title}
            actions={
              data && (
                <>
                  <FavoriteButton id={id} />
                  <IconButton aria-label="Поделиться" onClick={() => void share()}>
                    <Share2 size={22} />
                  </IconButton>
                </>
              )
            }
          />
        }
        state={{
          query: unavailable ? { ...query, isError: false } : query,
          empty: unavailable,
          emptyTitle: "Товар больше недоступен",
          emptyDescription: "",
          onEmpty: () => void navigate({ to: "/" }),
        }}
        gallery={
          <Gallery
            key={id}
            images={data?.images.map((image) => ({ ...image, src: image.src ?? "" })) ?? []}
            name={name}
            selectedIndex={selectedPhoto}
          />
        }
        info={
          <div className="space-y-3">
            <h1 className="text-title-1">{data?.name}</h1>
            {data?.brandId && data.brandName && (
              <p>
                <Link to="/b/$id" params={{ id: data.brandId }} className="text-primary-text">
                  {data.brandName} ›
                </Link>
              </p>
            )}
            {data && variant && (
              <>
                <Price
                  currency={data.currency}
                  amountMinor={variant.priceMinor}
                  oldMinor={variant.oldPriceMinor ?? undefined}
                  {...favorite.price}
                  size="display"
                />
                {favorite.reason && <p className="favorite-muted">{favorite.reason}</p>}
                <ProductFavorite id={id} variant={variant.id} selected={favorite.selected} reason={favorite.reason} />
                {data.variants.length > 1 && (
                  <fieldset aria-label="Фасовка" className="flex min-w-0 flex-wrap gap-2">
                    {data.variants.map((item) => (
                      <Chip
                        key={item.id}
                        selected={item.id === variant.id}
                        className="max-w-full whitespace-normal wrap-anywhere py-2 text-left"
                        onClick={() => {
                          void navigate({
                            to: ".",
                            search: (prev) => ({ ...prev, variant: item.id }),
                            replace: true,
                            resetScroll: false,
                          });
                        }}
                      >
                        {item.name}
                      </Chip>
                    ))}
                  </fieldset>
                )}
                {!variant.available && <p className="text-small text-muted-foreground">Нет в наличии</p>}
                {variant.available && variant.stock !== null && variant.stock > 0 && variant.stock <= 5 && (
                  <p className="text-small text-muted-foreground">Всего доступно {variant.stock} шт.</p>
                )}
              </>
            )}
            {data && variant?.groupPromos && (
              <ProductGroupOffers
                offers={variant.groupPromos}
                currency={data.currency}
                blocked={!cart.query.data || addPromoItems.isPending || cart.pendingProducts.size > 0}
                add={(parts) => {
                  if (cart.query.data && !addPromoItems.isPending)
                    addPromoItems.mutate(
                      {
                        input: { addItems: parts, expectedRevision: cart.query.data.revision },
                        key: crypto.randomUUID(),
                      },
                      { onSuccess: () => toast("Набор добавлен в корзину") },
                    );
                }}
              />
            )}
            {hasDetails && (
              <>
                {details && (
                  <p className="line-clamp-3 whitespace-pre-line text-body text-foreground-body">{details}</p>
                )}
                <Link to="/p/$id/details" params={{ id }} className="text-primary-text">
                  Подробнее о товаре ›
                </Link>
              </>
            )}
          </div>
        }
        buyBar={
          data &&
          variant &&
          (variant.available || value > 0 ? (
            value ? (
              <AddToCart
                size="lg"
                value={value}
                max={variant.available ? (variant.stock ?? 999) : 0}
                onChange={change}
                disabled={cart.pendingProducts.has(id) || !cart.query.data}
              />
            ) : (
              <Button
                size="lg"
                full
                aria-label="Добавить в корзину"
                onClick={() => change(1)}
                disabled={!cart.query.data}
                loading={cart.pendingProducts.has(id)}
              >
                Добавить · {formatMinor(favorite.price?.amountMinor ?? variant.priceMinor, data.currency)}
              </Button>
            )
          ) : (
            <Button full size="lg" variant="secondary" disabled>
              Нет в наличии
            </Button>
          ))
        }
        related={
          related.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-title-2">Ещё из категории</h2>
              <div className="grid grid-cols-2 gap-2">
                {related.map(({ id: productId, ...tile }) => (
                  <ProductTile key={productId} {...tile} />
                ))}
              </div>
            </section>
          )
        }
      />
      {variantSheet && <VariantsSheet id={variantSheet} onClose={() => setVariantSheet(undefined)} />}
      <Outlet />
    </>
  );
}
