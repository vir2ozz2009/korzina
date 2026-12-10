import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { cookieFrom, getAuth, postAuth } from "../../testing/auth";
import { setupPlatform } from "../../testing/platform";
import { mergeBuyer } from "../buyer/merge";
import { catalogSql, catalogStub } from "../catalog/testing";
import { buy, getQuote, setupCheckout } from "./testing";

beforeAll(async () => {
  await setupPlatform();
  await setupCheckout();
});

it("П-07/20/23: quote and receipt before contact, checkout still requires contact; optional receipt remains real proof", async () => {
  const Cookie = cookieFrom(await postAuth("/api/auth/guest?shop=lavka", {}));
  const { subject } = await (await getAuth("/api/auth/session?shop=lavka", { Cookie })).json<{ subject: string }>();
  expect((await buy("cart", { variantId: "sku-01", quantity: 1, expectedRevision: 0 }, Cookie)).status).toBe(200);
  expect(
    (
      await buy(
        "receiving",
        {
          receiving: { mode: "delivery", address: "Дом у сосны", apartment: "4" },
          expectedRevision: 1,
          complete: true,
        },
        Cookie,
      )
    ).status,
  ).toBe(200);
  const options = [
    {
      id: "transfer",
      template: "card",
      name: "Перевод",
      enabled: true,
      requiresReceipt: false,
      instruction: "Только тест",
    },
  ];
  await catalogSql(
    "UPDATE settings SET value=? WHERE key='purchase_payment'",
    JSON.stringify({ minimumMinor: 0, methods: ["transfer"], options }),
  );
  const quote = await getQuote(Cookie);
  expect(quote.phone).toBeNull();
  expect((await buy("checkout", { payment: "transfer", quoteRevision: quote.quoteRevision }, Cookie)).status).toBe(400);
  const proof = crypto.randomUUID();
  await catalogSql(
    "INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,expires_at) VALUES(?,?,'receipt','temp',1,30,'application/pdf',?,'file',?,?)",
    proof,
    subject,
    proof,
    Date.now(),
    Date.now() + 3600000,
  );
  expect(
    (await buy("checkout/receipt", { proofMediaId: proof, quoteRevision: quote.quoteRevision }, Cookie)).status,
  ).toBe(200);
  const stranger = cookieFrom(await postAuth("/api/auth/guest?shop=lavka", {}));
  expect(
    (await buy("checkout/receipt", { proofMediaId: proof, quoteRevision: quote.quoteRevision }, stranger)).status,
  ).toBe(409);
  expect((await postAuth("/api/auth/contact?shop=lavka", { phone: "+84912345678" }, { Cookie })).status).toBe(200);
  const next = await getQuote(Cookie);
  const command = { payment: "transfer", methodId: "transfer", quoteRevision: next.quoteRevision, proofMediaId: proof };
  const key = crypto.randomUUID();
  const order = await buy("checkout", command, Cookie, key);
  expect(order.status).toBe(201);
  const result = await order.json();
  expect(result).toMatchObject({ paymentStatus: "pending_review", receiving: { address: "Дом у сосны" } });
  expect(await (await buy("checkout", command, Cookie, key)).json()).toEqual(result);
});

it("П-08/23: trusted merge preserves own bound ready temp proof even without orders, and does not transfer unrelated temp files", async () => {
  const from = `guest:${crypto.randomUUID()}`,
    to = `telegram:${crypto.randomUUID()}`;
  const bound = crypto.randomUUID(),
    unrelated = crypto.randomUUID();
  for (const id of [bound, unrelated])
    await catalogSql(
      "INSERT INTO media(id,owner,purpose,status,ready,bytes,mime,request_key,fingerprint,created_at,expires_at) VALUES(?,?,'receipt','temp',1,30,'application/pdf',?,'file',?,?)",
      id,
      from,
      id,
      Date.now(),
      Date.now() + 3600000,
    );
  await catalogSql(
    "INSERT INTO checkout_receipts(media_id,customer,quoted_total_minor,payment_settings,expires_at) VALUES(?,?,100,'{}',?)",
    bound,
    from,
    Date.now() + 3600000,
  );
  await runInDurableObject(catalogStub(), (_shop, { storage }) =>
    storage.transactionSync(() =>
      mergeBuyer(storage, from, to, {
        id: "korzina-demo-lavka",
        mediaOrigin: "https://example.invalid",
        promotions: true,
      }),
    ),
  );
  expect(await catalogSql("SELECT owner FROM media WHERE id=?", bound)).toEqual([{ owner: to }]);
  expect(await catalogSql("SELECT customer FROM checkout_receipts WHERE media_id=?", bound)).toEqual([
    { customer: to },
  ]);
  expect(await catalogSql("SELECT owner FROM media WHERE id=?", unrelated)).toEqual([{ owner: from }]);
});
