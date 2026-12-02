import { expect } from "vitest";
import { customerCookie } from "../../auth/cookies";
import { getAuth, postAuth } from "../../testing/auth";
import { prepareCustomer } from "../auth/service";
import { catalogSql } from "../catalog/testing";

export const shop = "korzina-demo-lavka";
export const sellerPath = "/api/seller/favorite-product?store=lavka";
export const buyerPath = (sub = "") => `/api/favorite-product${sub}?shop=lavka`;
export const get = (sub: string, headers?: HeadersInit) => getAuth(buyerPath(sub), headers);
export const post = (sub: string, body: object, headers?: HeadersInit) => postAuth(buyerPath(sub), body, headers);
export const terms = {
  rateBps: 2000,
  assortment: { mode: "all" },
  startMode: "immediate",
  threshold: null,
  durationDays: null,
  changeDays: 1,
};

export async function buyer(id: number) {
  const subject = `telegram:${id}`;
  const { token, tokenHash, session } = await prepareCustomer(subject, "telegram");
  if (session.subject !== subject) throw new Error("Invalid buyer fixture");
  await catalogSql(
    "INSERT INTO sessions(token_hash,subject,kind,expires_at) VALUES(?,?,'telegram',?)",
    tokenHash,
    subject,
    session.expiresAt,
  );
  return { Cookie: `${customerCookie(shop)}=${token}` };
}
export async function confirm(variantId: string, headers: HeadersInit, action = "choose") {
  const preview = await getAuth(`${buyerPath(`/confirmation/${variantId}`)}&action=${action}`, headers);
  expect(preview.status).toBe(200);
  const { input } = await preview.json<{ input: object }>();
  return { ...input, action };
}
