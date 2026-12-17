import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

// Controlled API fixtures run locally. Telegram also exercises local-only staff invites.
const buyerOperations = "(?:cashback|favorite-product(?:-boundaries)?|quick-home|sheet-viewport)\\.spec\\.ts$";
const sellerOperations =
  "(?:banner-snap|banner-side|bugs-next|material-reopen|cashback-(?:refund|seller)|r6-seller-orders(?:-return)?|r7-promotions|made-to-order)\\.spec\\.ts$";
const telegram = "e2e/telegram-login\\.spec\\.ts$";
const uiSuites = {
  "telegram-ui": telegram,
  "promo-operations-ui": "e2e/promo-(batch-personal|detail-personal|example-personal|groups|recovery)\\.spec\\.ts$",
  "buyer-operations-ui": `e2e/${buyerOperations}`,
  "seller-operations-ui": `e2e/${sellerOperations}`,
  "promo-ui": "e2e/promo-(cart-followup|final|personal|visual)\\.spec\\.ts$",
  "customer-ui": "e2e/(customer-(back|buyer-offers|cart|offer)|telegram-back-reload)\\.spec\\.ts$",
};
const uiPattern = new RegExp(Object.values(uiSuites).join("|"));
// Keep smoke and its required frames together; the remaining core files use the other runner.
const coreCatalog =
  "(?:b2-feedback|block-one-map|catalog|deployment|product-tile|r5-search|seller-catalog|smoke)\\.spec\\.ts$";
const suites = {
  "core-catalog": `e2e/${coreCatalog}`,
  "core-operations": `e2e/(?!customer-|telegram-back-reload|purchase\\.spec|${Object.values(uiSuites)
    .map((files) => files.slice(4))
    .join("|")}|${coreCatalog})[^/]+\\.spec\\.ts$`,
  purchase: "e2e/purchase\\.spec\\.ts$",
};
const localSpecs = ["e2e/catalog.spec.ts", "e2e/seller-catalog.spec.ts", "e2e/workday.spec.ts"];
const isolated = [{ prefix: "src/features/seller/ui/sales/", files: "e2e/shop-settings\\.spec\\.ts$" }];
// Only these development tools are independent of application builds/deploys.
// Keep Cloudflare korzina-demo build watch exclusions aligned (see TESTING §1).
const tooling = new Set(["scripts/arch-rules.ts", "scripts/arch-rules.test.ts", "scripts/check-arch.ts"]);
export function classifyChanges(paths: string[], deleted = false) {
  const runtime = paths.filter((path) => !path.startsWith("docs/") && path !== "AGENTS.md");
  if (paths.length && !runtime.length)
    return { mode: "docs", matrix: [], local: false, builds: false, ui: [], localFiles: "" };
  // Deleting an allowlisted tool stays here: the tooling job requires all three files.
  if (runtime.length && runtime.every((path) => tooling.has(path)))
    return { mode: "tooling", matrix: [], local: false, builds: false, ui: [], localFiles: "" };
  const selected = new Set<string>();
  const ui = new Set<string>();
  let full = deleted || !paths.length;
  for (const path of runtime) {
    const rule = isolated.find(({ prefix }) => path.startsWith(prefix));
    // New helpers/config/shared code are deliberately not inferred from filenames.
    if (rule) selected.add(rule.files);
    else if (/^e2e\/[a-z-]+\.spec\.ts$/.test(path))
      (uiPattern.test(path) ? ui : selected).add(`${path.replaceAll(".", "\\.")}$`);
    else full = true;
  }
  const builtUi = [...ui].filter((files) => files !== telegram);
  return {
    mode: full ? "full" : "scoped",
    local: full || runtime.some((path) => localSpecs.includes(path)),
    localFiles: localSpecs
      .filter((path) => full || runtime.includes(path))
      .map((path) => `${path.replaceAll(".", "\\.")}$`)
      .join("|"),
    ui: full
      ? Object.entries(uiSuites).map(([name, files]) => ({ name, files, built: name !== "telegram-ui" }))
      : [
          ...(builtUi.length ? [{ name: "affected-ui", files: builtUi.join("|"), built: true }] : []),
          ...(ui.has(telegram) ? [{ name: "telegram-ui", files: telegram, built: false }] : []),
        ],
    builds: full || runtime.some((path) => !path.startsWith("e2e/")),
    matrix: full
      ? Object.entries(suites).map(([name, files]) => ({ name, files }))
      : [{ name: "affected", files: [...new Set(["e2e/deployment\\.spec\\.ts$", ...selected])].join("|") }],
  };
}

if (import.meta.main) {
  const { CI_BASE_SHA: base, CI_HEAD_SHA: head, GITHUB_OUTPUT: output } = process.env;
  if (!base || !head || !/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(head))
    throw new Error("Нужны CI_BASE_SHA и CI_HEAD_SHA");
  const args = ["diff", "--no-renames", "--name-only", "-z", `${base}...${head}`];
  const paths = execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
  const deleted = execFileSync("git", [...args.slice(0, 1), "--diff-filter=D", ...args.slice(1)], { encoding: "utf8" });
  const scope = classifyChanges(paths, Boolean(deleted));
  console.log(JSON.stringify({ ...scope, paths }, null, 2));
  if (output)
    appendFileSync(
      output,
      `mode=${scope.mode}\nmatrix=${JSON.stringify(scope.matrix)}\nlocal=${scope.local}\nbuilds=${scope.builds}\nui=${JSON.stringify(scope.ui)}\nlocalFiles=${scope.localFiles}\n`,
    );
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Объём проверок\n${scope.mode}; ${paths.length} файлов.\n`);
}
