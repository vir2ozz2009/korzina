import type { Material, MaterialPage } from "../src/shared/contracts/materials";
import { type APIRequestContext, expect } from "./test";

// Reuse an existing published photo. A photo fixture created by this test is
// hidden afterwards, preserving its record without changing later home budgets.
export async function preparePhotoCollection(
  buyer: APIRequestContext,
  seller: APIRequestContext,
  shop: string,
  product: string,
) {
  const suffix = `shop=${shop}&store=${shop}`;
  const published = await buyer.get(`/api/materials/collections?${suffix}`);
  const page = (await published.json()) as MaterialPage;
  if (page.items.some((item) => item.photo)) return null;
  const saved = (await (await seller.get(`/api/seller/materials/collections?${suffix}`)).json()) as MaterialPage;
  const previous = saved.items.find((item) => item.title === "Учебное фото BUG-035");
  const response = await seller.post(
    `/api/seller/materials/collections${previous ? `/${previous.id}` : ""}?${suffix}`,
    {
      data: {
        ...(previous ?? {}),
        title: "Учебное фото BUG-035",
        products: [product],
        publish: true,
        ...(previous ? { expectedVersion: previous.version } : {}),
      },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    },
  );
  expect(response.ok(), await response.text()).toBe(true);
  return response.json() as Promise<Material>;
}

export async function hidePhotoCollection(seller: APIRequestContext, shop: string, material: Material) {
  const response = await seller.post(
    `/api/seller/materials/collections/${material.id}/hide?shop=${shop}&store=${shop}`,
    {
      data: { expectedVersion: material.version },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    },
  );
  expect(response.ok(), "Учебная подборка сохранена скрытой").toBe(true);
}
