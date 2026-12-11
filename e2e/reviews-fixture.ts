import type { OrderSnapshot } from "../src/shared/contracts/checkout";
// Only the localhost E2E Worker imports this module. Uses its isolated test2 DO.
export function prepareReviews(storage: DurableObjectStorage, customer: string) {
  return storage.transactionSync(() => {
    storage.sql.exec("DELETE FROM product_reviews");
    storage.sql.exec("UPDATE review_state SET enabled=1,comments=1,version=version+1 WHERE id=1");
    storage.sql.exec("UPDATE products SET visible=1,published=1 WHERE id='product-01'");
    storage.sql.exec("UPDATE variants SET visible=1,stock=10,sale_pause=NULL WHERE id='sku-01'");
    const snapshot: OrderSnapshot = {
      revision: 0,
      currency: "VND",
      lines: [
        {
          image: null,
          variantId: "sku-01",
          productId: "product-01",
          name: "Томаты на ветке",
          unit: "500 г",
          quantity: 1,
          priceMinor: 65000,
          totalMinor: 65000,
        },
      ],
      itemsMinor: 65000,
      deliveryMinor: 0,
      totalMinor: 65000,
      receiving: { mode: "pickup" },
      fulfillment: { mode: "pickup", available: true, pickup: { address: "Учебный адрес", hours: "09:00–20:00" } },
      time: null,
      phone: "+84912345678",
      telegramLinked: false,
      payment: "cash",
      paymentStatus: "unpaid",
    };
    const row = storage.sql
      .exec<{ number: number }>(
        "INSERT INTO orders(customer,created_at,status,payment_status,snapshot) VALUES(?,?,'completed','unpaid',?) RETURNING number",
        customer,
        Date.now(),
        JSON.stringify(snapshot),
      )
      .one();
    return row.number;
  });
}
