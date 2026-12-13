import { runInDurableObject } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import { setupPlatform } from "../../testing/platform";
import { demoDescriptionChanges, updateDemoContent } from "./demo-content";
import { catalogRequest, catalogStub } from "./testing";

beforeAll(setupPlatform);
it("Т-25/26: точные старые значения заменяются один раз; правка продавца, SKU, цены и фото сохраняются", async () => {
  await (await catalogRequest("products/product-01")).arrayBuffer();
  await runInDurableObject(catalogStub(), (_instance, ctx) => {
    const s = ctx.storage;
    s.sql.exec("UPDATE products SET description=? WHERE id=?", demoDescriptionChanges[0].previous, "product-01");
    s.sql.exec("UPDATE products SET description='Описание продавца' WHERE id='product-05'");
    s.sql.exec("UPDATE variants SET name='Набор 2 × 500 г' WHERE id='sku-03'");
    s.sql.exec(
      "INSERT OR IGNORE INTO products(id,name,category_id,description) VALUES('showcase-berry-frozen','Голубика замороженная','fruit',?)",
      demoDescriptionChanges.at(-1)?.previous ?? "",
    );
    const before = s.sql.exec("SELECT id,price_minor,stock,position,photo_id FROM variants WHERE id='sku-03'").one();
    s.sql.exec("UPDATE products SET name='Томаты отборные' WHERE id='product-01'");
    const result = updateDemoContent(s);
    expect(s.sql.exec("SELECT description FROM products WHERE id='product-01'").one().description).toBe(
      "Томаты отборные для повседневных покупок.",
    );
    expect(result).toContainEqual({ id: "showcase-berry-frozen", field: "description", status: "updated" });
    expect(result).toContainEqual({ id: "product-01", field: "description", status: "updated" });
    expect(result).toContainEqual({ id: "product-05", field: "description", status: "preserved" });
    expect(s.sql.exec("SELECT description FROM products WHERE id='product-05'").one().description).toBe(
      "Описание продавца",
    );
    expect(s.sql.exec("SELECT name FROM variants WHERE id='sku-03'").one().name).toBe("2 × 500 г");
    expect(s.sql.exec("SELECT id,price_minor,stock,position,photo_id FROM variants WHERE id='sku-03'").one()).toEqual(
      before,
    );
    expect(updateDemoContent(s).some((r) => r.status === "updated")).toBe(false);
  });
});
