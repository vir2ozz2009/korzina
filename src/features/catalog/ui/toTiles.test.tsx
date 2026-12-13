import { expect, it, vi } from "vitest";
import type { StorefrontProduct } from "../../../shared/catalog/model";
import type { useCart } from "../../cart";
import { toTiles } from "./toTiles";

vi.mock("../../../app/bootstrap", () => ({ bootstrap: { slug: "one" } }));
vi.mock("../../favorites", () => ({ FavoriteButton: () => null }));
vi.mock("../../favorite-product", () => ({ favoriteOffer: () => ({ selected: "Ваш любимый товар" }) }));

it("Т-04/06/11: плитка суммирует упаковки и открывает выбор; отдельный SKU сохраняет цену/команду; доступные акции и короткий любимый сохраняются", () => {
  const first = {
    id: "small",
    name: "500 г",
    photoId: null,
    productId: "tomato",
    priceMinor: 10000,
    oldPriceMinor: null,
    stock: 3,
    available: true,
    visible: true,
  };
  const product: StorefrontProduct = {
    id: "tomato",
    name: "Томаты",
    categoryId: "food",
    brandId: null,
    image: null,
    rating: undefined,
    variants: [
      first,
      {
        ...first,
        id: "large",
        name: "1 кг",
        priceMinor: 18000,
        groupPromos: [{ type: "gift", id: "gift", buy: 2, gift: 1 }],
      },
    ],
  };
  const change = vi.fn();
  const line = {
    image: null,
    variantId: "large",
    productId: "tomato",
    quantity: 2,
    name: "Томаты",
    unit: "1 кг",
    priceMinor: 17500,
    stock: 2,
    available: true,
  };
  const cart = {
    query: { data: { lines: [line] } },
    mutation: { isError: false },
    pendingProducts: new Map([["tomato", "large"]]),
    change,
  } as unknown as ReturnType<typeof useCart>;
  const choose = vi.fn();
  const tile = toTiles({ products: [product], cart, choose, currency: "RUB" })[0];
  expect(tile).toMatchObject({
    unit: "1 кг",
    amountMinor: 17500,
    favoriteLabel: "Любимый",
    promotion: "3 по цене 2",
    quantityKey: "large",
    cart: { value: 2, max: 3, loading: true },
  });
  tile.variants?.open();
  expect(choose).toHaveBeenCalledWith("tomato");
  expect(change).not.toHaveBeenCalled();
  tile.cart.onChooseVariant?.();
  expect(choose).toHaveBeenCalledTimes(2);
  expect(change).not.toHaveBeenCalled();
  const single = toTiles({
    products: [{ ...product, variants: [product.variants[1]] }],
    cart,
    choose,
    currency: "RUB",
  })[0];
  expect(single.cart).toMatchObject({ value: 2, max: 2 });
  single.cart.onChange(1);
  expect(change).toHaveBeenCalledWith(line, 1, "RUB");
  cart.query.data = undefined;
  expect(toTiles({ products: [product], cart, choose, currency: "RUB" })[0]).toMatchObject({
    unit: "500 г",
    from: true,
    unknown: true,
    cart: { disabled: true },
  });
});
