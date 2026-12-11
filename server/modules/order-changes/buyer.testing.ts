import type { BuyerOrder } from "../../../src/shared/contracts/buyer-order";
import type { OrderSnapshot } from "../../../src/shared/contracts/checkout";
import type {
  BuyerCompositionEdits,
  BuyerCompositionQuote,
  OrderLine,
} from "../../../src/shared/contracts/order-changes";
import type { SellerOrder } from "../../../src/shared/contracts/seller-order";
import { getAuth, postAuth, sellerFixture } from "../../testing/auth";
import { signIn, snapshot } from "../../testing/orders";
import { catalogSql } from "../catalog/testing";

export const milk: OrderLine = {
  image: null,
  variantId: "sku-01",
  productId: "product-01",
  name: "Молоко",
  unit: "1 л",
  quantity: 2,
  priceMinor: 20_000,
  totalMinor: 40_000,
};
export const curd: OrderLine = {
  image: null,
  variantId: "sku-02",
  productId: "product-02",
  name: "Творог",
  unit: "200 г",
  quantity: 2,
  priceMinor: 30_000,
  totalMinor: 60_000,
};
export async function buyerCompositionFixture(options: Partial<OrderSnapshot> = {}, stage = "accepted") {
  const buyer = await signIn(snapshot.phone ?? "");
  const seller = await sellerFixture("korzina-demo-lavka");
  await catalogSql("UPDATE products SET sale_pause=NULL,published=1,visible=1");
  await catalogSql("UPDATE variants SET visible=1,sale_pause=NULL,stock=10,price_minor=15000,old_price_minor=NULL");
  const lines = options.lines ?? [milk, curd];
  const itemsMinor = lines.reduce((sum, line) => sum + line.totalMinor, 0);
  const saved = {
    ...snapshot,
    minimumMinor: 0,
    currency: "RUB",
    lines,
    itemsMinor,
    totalMinor: itemsMinor,
    ...options,
  };
  const [{ number }] = await catalogSql(
    "INSERT INTO orders(customer,created_at,status,payment_status,snapshot,fulfillment_state) VALUES(?,?,?,'confirmed',?,?) RETURNING number",
    buyer.subject,
    Date.now(),
    stage,
    JSON.stringify(saved),
    JSON.stringify({ packed: lines.map((line) => line.variantId) }),
  );
  const path = `/api/orders/${number}`;
  const headers = { Cookie: buyer.Cookie };
  const quote = (input: BuyerCompositionEdits) => postAuth(`${path}/edit/quote?shop=lavka`, input, headers);
  const preview = async (input: BuyerCompositionEdits) => (await quote(input)).json<BuyerCompositionQuote>();
  const save = (input: BuyerCompositionEdits & { quote: string }, key = crypto.randomUUID()) =>
    postAuth(`${path}/edit?shop=lavka`, input, { ...headers, "Idempotency-Key": key });
  const view = async () => (await getAuth(`${path}?shop=lavka`, headers)).json<BuyerOrder>();
  const sellerView = async () =>
    (await getAuth(`/api/seller/orders/${number}?store=lavka`, seller.headers)).json<SellerOrder>();
  return { number: Number(number), buyer, seller, headers, path, quote, preview, save, view, sellerView };
}
