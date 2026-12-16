import { type SellerProduct, sellerProductInput, sellerProductQuery } from "../../shared/contracts/seller-catalog";
import type { SellerProductPage } from "../../shared/contracts/seller-product-order";
import { HttpError } from "../../shared/http-error";
import { showcaseUnavailable } from "../../shared/showcase";

function productRow(product: SellerProduct) {
  return {
    ...product,
    waitingCount: product.madeToOrder ? 0 : Math.max(0, ...product.variants.map((v) => v.waitingCount ?? 0)),
    image: product.photos[0]?.image ?? null,
    priceMinor: product.variants[0]?.priceMinor ?? null,
    stock: product.variants.some((v) => v.stock === null)
      ? null
      : product.variants.reduce((n, v) => n + (v.stock ?? 0), 0),
    variantCount: product.variants.length,
  };
}
export function saveProduct(product: SellerProduct, input: unknown) {
  const parsed = sellerProductInput.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "Проверьте цену и остаток", "VALIDATION");
  const data = parsed.data;
  product.madeToOrder = data.madeToOrder ?? product.madeToOrder;
  const sameFields = [
    "name",
    "description",
    "ingredients",
    "storageNotes",
    "categoryId",
    "brandId",
    "status",
    "recommendations",
    "recommendationIds",
  ] as const;
  if (
    data.pause ||
    sameFields.some((key) => JSON.stringify(data[key]) !== JSON.stringify(product[key])) ||
    JSON.stringify(data.photos) !==
      JSON.stringify(
        product.photos.map((p) => ({ id: p.id, ...(p.image.cropPosition && { cropPosition: p.image.cropPosition }) })),
      ) ||
    data.variants.length !== product.variants.length ||
    data.variants.some((v, index) => {
      const p = product.variants[index];
      return (
        v.id !== p.id ||
        v.name !== p.name ||
        v.visible !== p.visible ||
        v.oldPriceMinor !== p.oldPriceMinor ||
        !!v.pause ||
        !!v.promoDates
      );
    })
  )
    throw new HttpError(400, showcaseUnavailable, "VALIDATION");
  for (const [index, v] of data.variants.entries()) {
    product.variants[index].priceMinor = v.priceMinor;
    product.variants[index].guideMinor = v.guideMinor ?? null;
    if (v.stock === null || v.stock > 0) product.variants[index].waitingCount = 0;
    product.variants[index].stock = v.stock;
    product.variants[index].stockRevision += 1;
  }
  product.revision += 1;
  return { product, conflicts: [], revision: product.revision };
}

export function productList(products: SellerProduct[], query: URLSearchParams): SellerProductPage {
  const parsed = sellerProductQuery.safeParse(Object.fromEntries(query));
  if (!parsed.success) throw new HttpError(400, "Проверьте фильтры", "VALIDATION");
  const q = parsed.data;
  const items = products
    .filter(
      (p) =>
        (!q.q || p.name.toLowerCase().includes(q.q.toLowerCase())) &&
        (!q.category || p.categoryId === q.category) &&
        (!q.brand || p.brandId === q.brand) &&
        (q.filter === "all" ||
          (q.filter === "low_stock" && p.variants.some((v) => v.stock !== null && v.stock > 0 && v.stock <= 10)) ||
          (q.filter === "out_of_stock" && p.variants.every((v) => v.stock === 0)) ||
          (q.filter === "hidden" && p.status === "hidden") ||
          (q.filter === "uncategorized" && !p.categoryId)),
    )
    .map(productRow);
  return { items, total: items.length, offset: 0, revision: 0, nextCursor: null };
}
