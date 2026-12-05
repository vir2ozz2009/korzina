import { beforeAll, expect, it } from "vitest";
import type { Material, MaterialDraft } from "../../../src/shared/contracts/materials";
import { materialDraft } from "../../../src/shared/contracts/materials";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";

const path = (s: string) => `/api/seller/materials${s}?store=lavka`;
let owner: Awaited<ReturnType<typeof sellerFixture>>;
const draft = (overrides: Partial<MaterialDraft> = {}) => materialDraft.parse({ title: "К завтраку", ...overrides });
const save = (kind: string, input: unknown, id?: string) =>
  postAuth(path(`/${kind}${id ? `/${id}` : ""}`), input, owner.headers);
async function saved(kind: string, input: unknown, id?: string) {
  const res = await save(kind, input, id);
  expect(res.status, await res.clone().text()).toBe(200);
  return res.json<Material>();
}
async function home() {
  return (await getAuth("/api/materials/home?shop=lavka")).json<{ banners: Material[] }>();
}
beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
  await catalogSql("DELETE FROM materials");
  owner = await sellerFixture("korzina-demo-lavka");
});

it("ДО-03: готовый фон сохраняется в API и предпросмотре, старые записи получают белый", async () => {
  for (const bannerBackground of ["white", "rose", "peach", "mint", "lilac", "blue", "sand", "dark"] as const) {
    const row = await saved("banners", draft({ bannerBackground }));
    expect(row.bannerBackground).toBe(bannerBackground);
  }
  for (const value of ["#ffffff", "red", "unknown", null, { color: "#ffffff" }])
    expect((await save("banners", { ...draft(), bannerBackground: value })).status).toBe(400);
  let row = await saved("banners", { ...draft({ bannerBackground: "dark", photoId: "demo-milk" }), publish: true });
  expect((await home()).banners[0].bannerBackground).toBe("dark");
  for (const bannerView of ["full", "image", "side"] as const) {
    row = await saved("banners", { ...row, bannerView, expectedVersion: row.version }, row.id);
    expect(row.bannerBackground).toBe("dark");
  }
  const preview = await postAuth(path("/banners/preview"), { draft: row, id: row.id }, owner.headers);
  expect((await preview.json<{ material: Material }>()).material.bannerBackground).toBe("dark");
  await catalogSql("UPDATE materials SET data=json_remove(data,'$.bannerBackground') WHERE id=?", row.id);
  expect((await (await getAuth(path(`/banners/${row.id}`), owner.headers)).json<Material>()).bannerBackground).toBe(
    "white",
  );
  await catalogSql("UPDATE materials SET data=json_set(data,'$.bannerBackground','future-color') WHERE id=?", row.id);
  expect((await home()).banners[0].bannerBackground).toBe("white");
});
