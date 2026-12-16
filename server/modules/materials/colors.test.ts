import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { type Material, materialDraft } from "../../../src/shared/contracts/materials";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { catalogSql } from "../catalog/testing";
import { setupCheckout } from "../checkout/testing";

const path = (s: string, store = "lavka") => `/api/seller/materials${s}?store=${store}`;
let owner: Awaited<ReturnType<typeof sellerFixture>>;
const draft = (extra: object = {}) => ({ ...materialDraft.parse({ title: "Цвета текста" }), ...extra });
async function saved(input: object, id = "") {
  const response = await postAuth(path(`/banners${id && `/${id}`}`), input, owner.headers);
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json<Material>();
}
const read = async (id: string) => (await getAuth(path(`/banners/${id}`), owner.headers)).json<Material>();
const home = async () => (await getAuth("/api/materials/home?shop=lavka")).json<{ banners: Material[] }>();
beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});
beforeEach(async () => {
  await catalogSql("DELETE FROM materials");
  owner = await sellerFixture("korzina-demo-lavka");
});

it("BUGS-NEXT А-07/08/11/13/15: старые данные, независимый null, старый формат, preview и публикация", async () => {
  let row = await saved(draft());
  expect([row.titleColor, row.textColor]).toEqual([null, null]);
  await catalogSql("UPDATE materials SET data=json_remove(data,'$.titleColor','$.textColor') WHERE id=?", row.id);
  expect([(await read(row.id)).titleColor, (await read(row.id)).textColor]).toEqual([null, null]);
  row = await saved(draft({ titleColor: "#123aBc", textColor: "#E5A017", expectedVersion: row.version }), row.id);
  expect([row.titleColor, row.textColor]).toEqual(["#123ABC", "#E5A017"]);
  expect((await home()).banners).toHaveLength(0);
  const preview = await postAuth(
    path("/banners/preview"),
    { draft: { ...row, titleColor: "#000000" }, id: row.id },
    owner.headers,
  );
  expect(preview.status).toBe(200);
  expect((await preview.json<{ material: Material }>()).material.titleColor).toBe("#000000");
  expect((await read(row.id)).titleColor).toBe("#123ABC");
  for (const bannerView of ["full", "image", "side"] as const) {
    row = await saved(draft({ bannerView, photoId: "demo-milk", expectedVersion: row.version }), row.id);
    expect([row.titleColor, row.textColor]).toEqual(["#123ABC", "#E5A017"]);
  }
  row = await saved(
    draft({ titleColor: null, textColor: "#FFFFFF", expectedVersion: row.version, publish: true }),
    row.id,
  );
  expect([(await home()).banners[0].titleColor, (await home()).banners[0].textColor]).toEqual([null, "#FFFFFF"]);
  expect(
    (await postAuth(path(`/banners/${row.id}/hide`), { expectedVersion: row.version }, owner.headers)).status,
  ).toBe(200);
  row = await read(row.id);
  row = await saved(draft({ expectedVersion: row.version, publish: true }), row.id);
  expect(row.textColor).toBe("#FFFFFF");
});

it("BUGS-NEXT А-10: неверный цвет отклонён у поля, атомарно с остальными данными", async () => {
  const row = await saved(draft({ titleColor: "#000000", textColor: "#FFFFFF", publish: true }));
  for (const field of ["titleColor", "textColor"]) {
    for (const color of ["#12", "red", "transparent", "#00000000", "var(--primary)", "<b>"]) {
      const response = await postAuth(
        path(`/banners/${row.id}`),
        draft({ title: "Не записывать", [field]: color, expectedVersion: row.version }),
        owner.headers,
      );
      expect(response.status).toBe(400);
      const result = await response.json<{ error: { details: { field: string } } }>();
      expect(result.error.details.field).toBe(field);
    }
  }
  const current = await read(row.id);
  expect([current.title, current.titleColor, current.textColor, current.version]).toEqual([
    row.title,
    "#000000",
    "#FFFFFF",
    row.version,
  ]);
});

it("BUGS-NEXT А-11/12/14: версия, повтор с тем же телом, другой цвет, изоляция и отзыв доступа", async () => {
  const row = await saved(draft({ titleColor: "#123ABC" }));
  const headers = { ...owner.headers, "Idempotency-Key": crypto.randomUUID() };
  const url = path(`/banners/${row.id}`);
  const input = draft({ titleColor: "#000000", textColor: "#FFFFFF", expectedVersion: row.version });
  const response = await postAuth(url, input, headers);
  expect(response.status).toBe(200);
  const first = await response.json<Material>();
  expect(await (await postAuth(url, input, headers)).json()).toEqual(first);
  const changed = await postAuth(url, { ...input, titleColor: "#FFFFFF" }, headers);
  expect(changed.status, await changed.clone().text()).toBe(409);
  expect((await postAuth(url, input, owner.headers)).status).toBe(409);
  expect((await read(row.id)).titleColor).toBe("#000000");
  const foreign = await getAuth(path(`/banners/${row.id}`, "test2"), owner.headers);
  expect(foreign.status, await foreign.clone().text()).toBe(403);
  const employee = await sellerFixture("korzina-demo-lavka", "employee", []);
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='manager' WHERE account_id=?")
    .bind(employee.accountId)
    .run();
  expect((await postAuth(path("/banners/preview"), { draft: input, id: row.id }, employee.headers)).status).toBe(403);
  await env.PLATFORM.prepare("DELETE FROM memberships WHERE account_id=?").bind(owner.accountId).run();
  expect((await postAuth(url, input, headers)).status).toBe(403);
});
