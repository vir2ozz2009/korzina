import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";

export const target = { origin: "https://demo.korzina.app", shop: "lavka", id: "korzina-demo-lavka" };
export const sumsHash = "bcf653ecb9f42426cd5e8cf55ca024837499f1c6028c5a1c7002605710ee3be3";
export const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
export const json = async (path) => JSON.parse(await readFile(path, "utf8"));
export const within = (root, path) => {
  const rel = relative(root, path);
  return rel !== ".." && !rel.startsWith("../") && !isAbsolute(rel);
};

export async function verifyBundle(directory, content) {
  const root = await realpath(directory);
  const sums = await readFile(resolve(root, "SHA256SUMS.txt"));
  assert(sha(sums) === sumsHash, "The agreed SHA256SUMS.txt changed");
  const checked = new Map();
  for (const line of sums.toString().trimEnd().split("\n")) {
    const match = /^([a-f0-9]{64}) {2}(.+)$/.exec(line);
    assert(match, "Invalid checksum line");
    const [, hash, name] = match;
    const path = await realpath(resolve(root, name));
    assert(within(root, path) && !checked.has(name), "Unsafe/duplicate asset path");
    const bytes = await readFile(path);
    assert(sha(bytes) === hash, `SHA-256 mismatch: ${name}`);
    checked.set(name, { path, hash, bytes: bytes.length });
  }
  const manifest = await json(resolve(root, "manifest.json"));
  assert(
    JSON.stringify(manifest.target) === JSON.stringify({ origin: target.origin, shop: target.shop }),
    "Wrong bundle target",
  );
  assert(manifest.assets.length === 47 && new Set(manifest.assets.map((a) => a.path)).size === 47, "Expected 47 PNGs");
  assert(new Set(manifest.assets.map((a) => a.sha256)).size === 47, "Duplicate PNG bytes");
  for (const a of manifest.assets) {
    const record = checked.get(a.path);
    assert(record && record.hash === a.sha256 && record.bytes === a.bytes, `Manifest mismatch: ${a.path}`);
    const bytes = await readFile(record.path);
    assert(
      bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
        bytes.readUInt32BE(16) === a.width &&
        bytes.readUInt32BE(20) === a.height,
      `PNG dimensions: ${a.path}`,
    );
  }
  assert(
    content.products.length === 26 && content.categories.length === 7 && content.collections.length === 6,
    "Wrong content counts",
  );
  for (const p of content.products) {
    const source = manifest.products.find((row) => row.id === p.id);
    assert(
      source && source.title === p.title && JSON.stringify(source.photos) === JSON.stringify(p.assets),
      `Gallery mismatch: ${p.id}`,
    );
    assert(
      content.categories.some((c) => c.id === p.category),
      `Category missing: ${p.id}`,
    );
    assert(
      p.variants.every((v) => Number.isSafeInteger(v.price) && v.price > 0 && v.stock > 0),
      `Invalid price/stock: ${p.id}`,
    );
  }
  for (const c of content.categories)
    assert(
      content.products.some((p) => p.category === c.id),
      `Empty category: ${c.id}`,
    );
  for (const c of content.collections)
    assert(
      c.products.length >= 4 &&
        c.products.length <= 8 &&
        c.products.every((id) => content.products.some((p) => p.id === id)),
      `Invalid collection: ${c.id}`,
    );
  const pairs = content.reviews.map((r) => `${r.syntheticCustomerKey}:${r.product}`);
  assert(pairs.length >= 36 && new Set(pairs).size === pairs.length, "Duplicate review customer/product");
  assert(new Set(content.reviews.map((r) => r.product)).size === 12, "Expected 12 rated products");
  return {
    assets: manifest.assets.map((a) => ({ ...a, ...checked.get(a.path), source: a.path })),
    version: sha(sums.toString() + JSON.stringify(content)),
  };
}
