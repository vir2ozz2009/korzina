import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test from "node:test";
import { httpApi } from "./import.mjs";
import { Journal } from "./journal.mjs";
import { requireQuietShop } from "./samples.mjs";

test("refuses another origin before credentials or bytes leave the process", async () => {
  let requests = 0;
  const api = httpApi("private-session", async () => {
    requests++;
  });
  await assert.rejects(api("https://example.com/api/media/upload", new Uint8Array([1]), "key", true), /another origin/);
  assert.equal(requests, 0);
});

test("dry-run never creates a journal or sends a mutation", async () => {
  const dir = await mkdtemp(`${tmpdir()}/demo-dry-`);
  try {
    const path = `${dir}/state.json`;
    const journal = await Journal.load(path, "version", false);
    let requests = 0;
    await assert.rejects(
      journal.command("product", "/api/seller/catalog/products", {}, async () => {
        requests++;
      }),
      /dry-run/,
    );
    await assert.rejects(readFile(path), { code: "ENOENT" });
    assert.equal(requests, 0);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("replays the exact request after a lost response and stops expired ambiguous commands", async () => {
  const dir = await mkdtemp(`${tmpdir()}/demo-resume-`);
  try {
    const path = `${dir}/state.json`;
    const journal = await Journal.load(path, "version");
    await assert.rejects(
      journal.command("order", "/api/checkout", { quoteRevision: "original", payment: "cash" }, async () => {
        throw Error("lost response");
      }),
      /lost response/,
    );
    const resumed = await Journal.load(path, "version");
    const expected = resumed.data.commands.order;
    const result = await resumed.command(
      "order",
      "/api/checkout",
      { quoteRevision: "different", payment: "cash" },
      async (_path, request, key) => {
        assert.deepEqual(request, { quoteRevision: "original", payment: "cash" });
        assert.equal(key, expected.key);
        return { number: 7 };
      },
    );
    assert.equal(result.number, 7);
    expected.done = false;
    expected.time = Date.now() - 24 * 3600_000;
    await resumed.save();
    let requests = 0;
    await assert.rejects(
      resumed.command("order", "/api/checkout", {}, async () => {
        requests++;
      }),
      /expired command/,
    );
    assert.equal(requests, 0);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("refuses synthetic checkout when staff notifications have recipients", async () => {
  await assert.rejects(
    requireQuietShop(async () => ({ recipients: [{ names: ["Owner"] }] })),
    /real recipients/,
  );
});
