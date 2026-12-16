import { expect } from "vitest";
import type { ApplicationHistory } from "../../../src/shared/contracts/made-to-order";
import { customerCookie } from "../../auth/cookies";
import { newToken, tokenHash } from "../../auth/tokens";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { catalogSql } from "../catalog/testing";
export const shop = "korzina-demo-lavka";
let sequence = 910010000;
export async function applicationBuyer(kind: "telegram" | "guest" = "telegram") {
  const token = newToken(),
    subject = `${kind}:${++sequence}`;
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,?,?)",
    await tokenHash(token),
    subject,
    kind,
    Date.now() + 86400000,
  );
  return { subject, headers: { Cookie: `${customerCookie(shop)}=${token}` } };
}
export async function applicationProduct(made = true) {
  const id = crypto.randomUUID(),
    variant = crypto.randomUUID();
  await catalogSql("INSERT INTO categories(id,name) VALUES(?,'Тест')", id);
  await catalogSql(
    "INSERT INTO products(id,name,category_id,published,visible,made_to_order) VALUES(?,'Блинный торт',?,1,1,?)",
    id,
    id,
    Number(made),
  );
  await catalogSql(
    "INSERT INTO variants(id,product_id,name,price_minor,stock,visible) VALUES(?,?,'1 кг',1000,0,1)",
    variant,
    id,
  );
  return { id, variant };
}
export async function applicationFixture() {
  const product = await applicationProduct(),
    buyer = await applicationBuyer(),
    seller = await sellerFixture(shop, "employee", ["chat"]);
  const { env } = await import("cloudflare:workers");
  await env.PLATFORM.prepare("UPDATE memberships SET team_role='custom' WHERE shop_id=? AND account_id=?")
    .bind(shop, seller.accountId)
    .run();
  const response = await postAuth(
    "/api/applications?shop=lavka",
    { productId: product.id, text: "Нужен торт с ягодами, 2 кг" },
    buyer.headers,
  );
  expect(response.status).toBe(200);
  const { id } = await response.json<{ id: string }>();
  const path = `/api/applications/${id}?shop=lavka`;
  const history = async () => (await getAuth(path, buyer.headers)).json<ApplicationHistory>();
  const offer = async (amountMinor = 320000, description = "С ягодами, 2 кг") => {
    const state = await history();
    return postAuth(
      `/api/seller/applications/${id}/offer?store=lavka`,
      { expectedRevision: state.revision, amountMinor, description },
      seller.headers,
    );
  };
  return { id, product, buyer, seller, path, history, offer };
}
