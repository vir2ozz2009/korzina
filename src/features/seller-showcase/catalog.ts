import { type SellerProduct, sellerProductInput } from "../../shared/contracts/seller-catalog";
import { HttpError } from "../../shared/http-error";
import { showcaseUnavailable } from "../../shared/showcase";
export function productRow(product: SellerProduct) {
  return {
    ...product,
    image: product.photos[0]?.image ?? null,
    priceMinor: product.variants[0]?.priceMinor ?? null,
    stock: product.variants.reduce((n, v) => n + (v.stock ?? 0), 0),
    variantCount: product.variants.length,
  };
}
export function saveProduct(product: SellerProduct, input: unknown) {
  const parsed = sellerProductInput.safeParse(input);
  if (!parsed.success) throw new HttpError(400, "Проверьте цену и остаток", "VALIDATION");
  const data = parsed.data;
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
    product.variants[index].stock = v.stock;
    product.variants[index].stockRevision += 1;
  }
  product.revision += 1;
  return { product, conflicts: [], revision: product.revision };
}
