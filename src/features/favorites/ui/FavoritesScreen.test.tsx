import { screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it, vi } from "vitest";
import { catalog, emptyCart, offers, preloadStorefrontRoutes, storefront } from "../../../testing/storefront";

vi.mock("../../../app/bootstrap", async (original) => {
  const actual = await original<typeof import("../../../app/bootstrap")>();
  return { ...actual, bootstrap: { ...actual.bootstrap, mediaOrigin: "https://photos.example" } };
});
beforeAll(() => preloadStorefrontRoutes("/favorites"));

it("BUG-004: favorites resolve an uploaded cover and every responsive candidate at the data boundary", async () => {
  localStorage.setItem("korzina:korzina-demo-test2:favorites", '["product-01"]');
  const image = {
    src: "/shop/media/original-800.webp",
    srcSet: "/shop/media/original-400.webp 400w, /shop/media/original-800.webp 800w",
    original: { src: "/shop/media/original.webp" },
    cropPosition: { x: 0.2, y: 0.7 },
  };
  const router = await storefront("/favorites", (url) => {
    if (url.pathname === "/api/favorites/tiles")
      return Response.json({ items: [{ ...catalog.items[0], image }], offers: offers.items, currency: "VND" });
    if (url.pathname === "/api/cart") return Response.json(emptyCart);
    if (url.pathname === "/api/auth/contact")
      return Response.json({ phone: null, telegramLinked: false, region: "VN" });
    return new Response(null, { status: 404 });
  });
  await screen.findAllByRole("link", { name: /Томаты/ });
  await waitFor(() => {
    const img = document.querySelector("[data-product-photo] img");
    expect(img?.getAttribute("src")).toBe("https://photos.example/shop/media/original-800.webp");
    expect(img?.getAttribute("srcset")).toBe(
      "https://photos.example/shop/media/original-400.webp 400w, https://photos.example/shop/media/original-800.webp 800w",
    );
  });
  await router.invalidate();
  expect(image.src).toBe("/shop/media/original-800.webp");
});
