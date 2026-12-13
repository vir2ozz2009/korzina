type Inventory = { available: boolean; stock: number | null };

// Public product and Cart can refresh in either order. An explicit stop from
// either response must still allow decrease, never another stock increase.
export function currentInventory(product: Inventory, line?: Inventory): Inventory {
  return {
    available: product.available && (line?.available ?? true),
    stock: product.stock === null ? (line?.stock ?? null) : Math.min(product.stock, line?.stock ?? product.stock),
  };
}
