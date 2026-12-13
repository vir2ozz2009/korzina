import { Link, Outlet, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Share2 } from "lucide-react";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { useToast } from "../../../app/shell/ToastProvider";
import { ProductTemplate } from "../../../app/templates/ProductTemplate";
import { storefrontProducts } from "../../../shared/catalog/model";
import { selectOffer } from "../../../shared/catalog/offer";
import { quantityState } from "../../../shared/catalog/quantity";
import { HttpError } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { AddToCart } from "../../../ui/AddToCart";
import { Button } from "../../../ui/Button";
import { Gallery } from "../../../ui/Gallery";
import { IconButton } from "../../../ui/IconButton";
import { Price } from "../../../ui/Price";
import { ProductTile } from "../../../ui/ProductTile";
import { useCart, useCartRecalculating } from "../../cart";
import { favoriteOffer, ProductFavorite } from "../../favorite-product";
import { FavoriteButton } from "../../favorites";
import { ProductReviews } from "../../reviews";
import { readBundleAttempt } from "../bundle-attempt";
import { currentInventory } from "../inventory";
import { useProduct } from "../product-api";
import { VariantsSheet } from "./DeferredVariantsSheet";
import { ProductGroupOffers } from "./ProductGroupOffers";
import { ProductVariants } from "./ProductVariants";
import { shareProduct } from "./share-product";
import { toTiles } from "./toTiles";

export function ProductScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useProduct(id);
  const cart = useCart();
  const navigate = useNavigate();
  const toast = useToast();
  const busy = useCartRecalculating();
  const { variant: preferred } = useSearch({ from: "/p/$id" });
  const [variantSheet, setVariantSheet] = useState<string>();
  const data = query.data;
  const offer = data ? selectOffer(data.variants, cart.query.data?.lines ?? [], id) : undefined;
  const variant = data?.variants.find((item) => item.id === preferred) ?? offer?.variant;
  const favorite = favoriteOffer(cart.favoritePrices, id, variant?.id ?? "");
  const line = cart.confirmedCart?.lines.find((line) => line.variantId === variant?.id);
  const value = line?.quantity ?? 0;
  const stock = variant
    ? quantityState(
        currentInventory(data?.variants.find((v) => v.id === variant.id) ?? variant, line),
        value,
        cart.confirmedCart?.lines.length,
      )
    : undefined;
  const uncertain = !!readBundleAttempt();
  const updating = busy || uncertain || cart.query.isFetching || !cart.confirmedCart;
  const name = data?.name ?? "Товар";
  const unavailable = query.error instanceof HttpError && query.error.status === 404;
  const title = bootstrap?.name ?? "";
  const details = data?.description.trim();
  const selectedPhoto = variant?.photoId ? data?.images.findIndex((image) => image.id === variant.photoId) : undefined;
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
        image: data.images.find((image) => image.id === variant.photoId) ?? data.images[0] ?? null,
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
                  <IconButton aria-label="Поделиться" onClick={() => void shareProduct(id, name, toast)}>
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
        gallery={<Gallery key={id} images={data?.images ?? []} name={name} selectedIndex={selectedPhoto} />}
        info={
          <section className="b2-info">
            <h1 className="text-title-1">{data?.name}</h1>
            {data && variant && (
              <>
                <div className="b2-product-pricing">
                  <div className={`b2-price-line ${!variant.available && !value ? "b2-unavailable-price" : ""}`}>
                    <Price
                      currency={data.currency}
                      amountMinor={variant.priceMinor}
                      oldMinor={variant.oldPriceMinor ?? undefined}
                      {...favorite.price}
                      size="display"
                    />
                    <span className="b2-unit">· {variant.name}</span>
                  </div>
                  {!variant.available && !value && <p className="b2-unavailable">Нет в наличии</p>}
                </div>
                <ProductVariants
                  variants={data.variants}
                  selected={variant.id}
                  lines={cart.confirmedCart?.lines ?? []}
                  prices={cart.favoritePrices}
                  productId={id}
                  currency={data.currency}
                />
                {(variant.available || value > 0) && stock?.reason && <p className="b2-stock">{stock.reason}</p>}
                <div className="b2-meta">
                  {data.brandId && data.brandName && (
                    <Link to="/b/$id" params={{ id: data.brandId }}>
                      {data.brandName} ›
                    </Link>
                  )}
                  <ProductReviews id={id} />
                </div>
                <div className="b2-offers">
                  <ProductFavorite
                    id={id}
                    variant={variant.id}
                    selected={favorite.selected}
                    reason={
                      cart.confirmedCart?.adjustments.find((a) =>
                        a.allocations?.some((part) => part.variantId === variant.id && part.amount > 0),
                      )?.label ?? favorite.reason
                    }
                  />
                  <ProductGroupOffers
                    offers={variant.groupPromos ?? []}
                    currency={data.currency}
                    variantId={variant.id}
                    max={stock?.max ?? 0}
                  />
                </div>
              </>
            )}
            <div className="b2-details" id="product-details">
              {details && (
                <section>
                  <h2>Описание</h2>
                  <p className="whitespace-pre-line">{details}</p>
                </section>
              )}
              {data?.ingredients?.trim() && (
                <section>
                  <h2>Состав</h2>
                  <p className="whitespace-pre-line">{data.ingredients}</p>
                </section>
              )}
              {data?.storageNotes?.trim() && (
                <section>
                  <h2>Хранение</h2>
                  <p className="whitespace-pre-line">{data.storageNotes}</p>
                </section>
              )}
            </div>
            {data && <ProductReviews id={id} comments />}
          </section>
        }
        buyBar={
          data &&
          variant &&
          (variant.available || value > 0) && (
            <div className="b2-buy-bar">
              {updating ? (
                <div className="b2-buy-process" role="status">
                  {uncertain && !busy ? "Результат ещё неизвестен" : "Обновляем…"}
                </div>
              ) : value > 0 ? (
                <AddToCart
                  size="lg"
                  value={value}
                  max={stock?.max ?? 0}
                  onChange={change}
                  disabled={updating}
                  limitReason={null}
                  summary={
                    <>
                      {value} шт. · {variant.name}
                      <br />
                      {line?.totalMinor !== undefined ? formatMinor(line.totalMinor, data.currency) : "Обновляем…"}
                    </>
                  }
                />
              ) : (
                <Button
                  size="lg"
                  full
                  aria-label="Добавить в корзину"
                  onClick={() => change(1)}
                  disabled={updating || (stock?.max ?? 0) <= 0}
                >
                  Добавить · {formatMinor(favorite.price?.amountMinor ?? variant.priceMinor, data.currency)}
                </Button>
              )}
            </div>
          )
        }
        related={
          related.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-title-2">Ещё из категории</h2>
              <div className="grid grid-cols-2 gap-3">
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
