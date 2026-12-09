// Operational tool; never imported by the application or production seed.
import { mkdir, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assert, json, sha, target, verifyBundle, within } from "./assets.mjs";
import { checkCatalog, inventory, plan } from "./catalog-read.mjs";
import { applyCatalog } from "./catalog-write.mjs";
import { Journal } from "./journal.mjs";
import { applyPromotions, applySamples, requireQuietShop } from "./samples.mjs";

export { applyCatalog, checkCatalog, inventory, Journal, plan, verifyBundle };

// A local session file is created by the normal browser sign-in, never by SQL.
// This transport also works from a browser page via fetch without exporting cookies.
export function httpApi(cookie, fetcher = fetch, bearer) {
  return async (path, body, key, binary = false) => {
    const url = new URL(path, target.origin);
    assert(url.origin === target.origin && url.pathname.startsWith("/api/"), "Refusing another origin");
    url.searchParams.set("shop", target.shop);
    url.searchParams.set("store", target.shop);
    const request = {
      method: body === undefined ? "GET" : "POST",
      redirect: "manual",
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        Origin: target.origin,
        ...(body === undefined
          ? {}
          : { "Content-Type": binary ? "image/png" : "application/json", "Idempotency-Key": key }),
      },
      body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
    };
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetcher(url, request);
      if (response.status !== 429 || attempt === 2) break;
      const seconds = Number(response.headers.get("Retry-After"));
      assert(
        Number.isFinite(seconds) && seconds > 0 && seconds <= 60,
        "Rate limited; resume later with the same journal",
      );
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 100));
    }
    assert(response.ok, `${url.pathname}: HTTP ${response.status} (no credentials or response body logged)`);
    return response.json();
  };
}

async function main() {
  const args = process.argv.slice(2),
    value = (flag) => args[args.indexOf(flag) + 1];
  assert(
    args.includes("--assets") && args.includes("--journal"),
    "Usage: node --use-env-proxy import.mjs --assets PRIVATE_DIR --journal PRIVATE_JSON [--session PRIVATE_STORAGE_STATE] [--apply --recovery-run NATIVE_RUN_KEY]",
  );
  const content = await json(
    fileURLToPath(new URL("../../docs/tasks/DEMO-PRESENTATION-content.json", import.meta.url)),
  );
  const bundle = await verifyBundle(value("--assets"), content);
  const journalPath = resolve(value("--journal"));
  assert(
    !within(resolve(fileURLToPath(new URL("../..", import.meta.url))), journalPath),
    "Journal must be outside the repository",
  );
  let cookie = "";
  if (args.includes("--session")) {
    const path = resolve(value("--session"));
    assert(((await stat(path)).mode & 0o077) === 0, "Session file must be private (chmod 600)");
    const state = await json(path);
    cookie = state.cookies
      .filter(
        (c) => c.domain === "demo.korzina.app" && (!c.expires || c.expires === -1 || c.expires * 1000 > Date.now()),
      )
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
  }
  const api = httpApi(cookie);
  const apply = args.includes("--apply");
  const journal = await Journal.load(journalPath, bundle.version, apply);
  const snapshot = args.includes("--inventory") ? await json(value("--inventory")) : null;
  assert(
    !snapshot || (!apply && snapshot.target?.id === target.id && snapshot.source === "cloudflare-read-only"),
    "An inventory snapshot is allowed only for dry-run of the exact shop",
  );
  const before = snapshot?.inventory ?? (await inventory(api));
  console.log(
    JSON.stringify(
      {
        version: bundle.version,
        mode: apply ? "apply" : "dry-run",
        records: plan(content, before, journal),
        samples: { orders: 3, reviews: 36, replies: 4, promotions: 2, productDiscounts: 3, cashbackBps: 500 },
      },
      null,
      2,
    ),
  );
  if (!apply) return;
  const sellerId = (await api("/api/platform/auth/session")).accountId;
  assert(
    sellerId && (!journal.data.actor || journal.data.actor === sellerId),
    "Resume requires the same seller account",
  );
  assert(
    args.includes("--recovery-run"),
    "Apply requires a native backup successfully restored in isolation; the old shop.zip is not a native run",
  );
  const run = value("--recovery-run");
  assert(run.startsWith("korzina-prod/v1/runs/"), "Invalid native recovery manifest");
  // prepare verifies SQLite, registry and media in RestoreShop/RESTORE_* only.
  // Never call /apply: that endpoint would replace the live shop.
  await api(`/api/platform/admin/recovery/${target.id}/prepare`, { run }, `dp.prepare.${sha(run).slice(0, 32)}`);
  await requireQuietShop(api);
  const parent = dirname(journalPath);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const lock = `${journalPath}.lock`;
  await mkdir(lock, { mode: 0o700 });
  try {
    journal.data.actor = sellerId;
    await journal.save();
    await applyCatalog(content, bundle, before, journal, api);
    await applyPromotions(content, journal, api);
    const samples = await applySamples(content, journal, api, (token) => httpApi("", fetch, token));
    console.log(
      JSON.stringify({
        ...(await checkCatalog(content, journal, api, true)),
        ...samples,
        remaining: [
          "about text",
          "Telegram-only personal offers, favorite, regular and referral examples",
          "390px browser checkout and seller order",
          "data version acceptance",
        ],
      }),
    );
  } finally {
    await rm(lock, { recursive: true });
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
