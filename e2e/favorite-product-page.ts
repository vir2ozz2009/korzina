import { fixtureResponse } from "../scripts/favorite-product-fixture";
import { htmlFixture } from "./favorite-product-data";
import { favoriteFixture } from "./favorite-product-fixture";
import type { Page } from "./test";

export async function setup(page: Page, scene = "first") {
  const f = favoriteFixture(scene);
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill(
        fixtureResponse(f, url, req.postData() ? req.postDataJSON() : undefined, req.headers()["idempotency-key"]),
      );
    }
    if (req.resourceType() === "document") {
      const resp = await route.fetch();
      return route.fulfill({ response: resp, body: htmlFixture(await resp.text(), f.published) });
    }
    return route.continue();
  });
  return f;
}
