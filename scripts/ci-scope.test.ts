import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyChanges } from "./ci-scope.ts";

describe("CI-FAST: выбор проверок закрыт по умолчанию", () => {
  it("полный набор включает каждый существующий spec ровно в одну группу", () => {
    const groups = [...classifyChanges(["unknown.ts"]).matrix, ...classifyChanges(["unknown.ts"]).ui].map(
      ({ files }) => new RegExp(files),
    );
    for (const file of readdirSync("e2e").filter((file) => file.endsWith(".spec.ts")))
      expect(groups.filter((regex) => regex.test(`e2e/${file}`)).length, file).toBe(1);
  });
  it("BL-29/30: прежние core-сценарии сохранены ровно один раз, моки отделены от интеграции", () => {
    const full = classifyChanges(["unknown.ts"]);
    const core = full.matrix.filter(({ name }) => name.startsWith("core-"));
    const operations = [
      ...core,
      ...full.ui.filter(({ name }) => ["buyer-operations-ui", "seller-operations-ui"].includes(name)),
    ];
    expect(core.map(({ name }) => name)).toEqual(["core-catalog", "core-operations"]);
    const previous =
      /e2e\/(?!customer-|telegram-back-reload|promo-|purchase\.spec|telegram-login\.spec)[^/]+\.spec\.ts$/;
    for (const file of [...readdirSync("e2e"), "future-feature.spec.ts", "customer-future.spec.ts"]) {
      const path = `e2e/${file}`;
      expect(operations.filter(({ files }) => new RegExp(files).test(path)).length, path).toBe(
        Number(previous.test(path)),
      );
    }
    expect(new RegExp(core[0].files).test("e2e/smoke.spec.ts")).toBe(true);
    for (const file of ["materials", "shop-settings", "workday", "future-feature", "promo-future"])
      expect(new RegExp(core[1].files).test(`e2e/${file}.spec.ts`), file).toBe(true);
    expect(new RegExp(core[1].files).test("e2e/made-to-order.spec.ts")).toBe(false);
  });
  it.each([
    "banner-snap",
    "banner-side",
    "bugs-next",
    "material-reopen",
    "cashback-refund",
    "cashback-seller",
    "cashback",
    "favorite-product-boundaries",
    "favorite-product",
    "quick-home",
    "r6-seller-orders-return",
    "r6-seller-orders",
    "r7-promotions",
    "made-to-order",
    "sheet-viewport",
  ])("BL-30: %s с API-фикстурами проверяется локально, включая scoped diff", (name) => {
    const path = `e2e/${name}.spec.ts`;
    const full = classifyChanges(["unknown.ts"]);
    expect(full.ui.filter(({ files }) => new RegExp(files).test(path))).toHaveLength(1);
    expect(full.matrix.some(({ files }) => new RegExp(files).test(path))).toBe(false);
    const scoped = classifyChanges([path]);
    expect(scoped.ui.some(({ files }) => new RegExp(files).test(path))).toBe(true);
    expect(scoped.matrix.some(({ files }) => new RegExp(files).test(path))).toBe(false);
    expect(scoped.matrix.some(({ files }) => new RegExp(files).test("e2e/deployment.spec.ts"))).toBe(true);
  });
  it.each([
    "telegram-login",
    "promo-batch-personal",
    "promo-detail-personal",
    "promo-example-personal",
    "promo-groups",
    "promo-recovery",
  ])("BL-30: %s сохраняет покрытие локально в нужном серверном режиме", (name) => {
    const path = `e2e/${name}.spec.ts`;
    for (const changes of [[path], [path, "e2e/cashback.spec.ts"], ["unknown.ts"]]) {
      const scope = classifyChanges(changes);
      const groups = scope.ui.filter(({ files }) => new RegExp(files).test(path));
      expect(groups).toHaveLength(1);
      expect(groups[0].built).toBe(name !== "telegram-login");
      expect(scope.matrix.some(({ files }) => new RegExp(files).test(path))).toBe(false);
      expect(scope.matrix.some(({ files }) => new RegExp(files).test("e2e/deployment.spec.ts"))).toBe(true);
    }
  });
  it("документы без runtime", () => {
    expect(classifyChanges(["docs/TESTING.md", "AGENTS.md"])).toEqual({
      mode: "docs",
      matrix: [],
      local: false,
      builds: false,
      ui: [],
      localFiles: "",
    });
  });
  it("удаление документов не требует preview", () => {
    expect(classifyChanges(["docs/old.md"], true)).toEqual({
      mode: "docs",
      matrix: [],
      local: false,
      builds: false,
      ui: [],
      localFiles: "",
    });
  });
  it.each(["scripts/arch-rules.ts", "scripts/arch-rules.test.ts", "scripts/check-arch.ts"])(
    "%s проверяется как инструмент, включая смешивание с документами и удаление",
    (path) => {
      expect(classifyChanges(["AGENTS.md", path])).toEqual({
        mode: "tooling",
        matrix: [],
        local: false,
        builds: false,
        ui: [],
        localFiles: "",
      });
      expect(classifyChanges([path], true).mode).toBe("tooling");
    },
  );
  it.each([
    "src/shared/money.ts",
    "scripts/preview.ts",
    "scripts/file-length-baseline.ts",
    "scripts/ci-scope.ts",
    "package.json",
    "unknown.ts",
  ])("инструмент вместе с %s сохраняет полный набор", (path) =>
    expect(classifyChanges(["scripts/arch-rules.ts", path]).mode).toBe("full"),
  );
  it("пустой diff и удаление не обходят полный набор", () => {
    expect(classifyChanges([]).mode).toBe("full");
    expect(classifyChanges(["e2e/purchase.spec.ts"], true).mode).toBe("full");
  });
  it.each([
    "src/shared/money.ts",
    "server/platform/auth.ts",
    "server/modules/orders/routes.ts",
    "src/ui/Button.tsx",
    "src/styles/tokens.css",
    "src/features/seller/http.ts",
    "package-lock.json",
    ".github/workflows/check.yml",
    "e2e/new-helper.ts",
    "unknown.ts",
  ])("%s сохраняет полный набор, включая смешанный PR", (path) => {
    expect(classifyChanges(["docs/TESTING.md", "src/features/seller/ui/sales/StatsCard.tsx", path]).mode).toBe("full");
  });
  it("правка сценария выбирает его и короткую проверку публикации", () => {
    const result = classifyChanges(["e2e/promo-final.spec.ts"]);
    expect(result.mode).toBe("scoped");
    const selected = new RegExp(result.ui[0].files);
    expect(selected.test("e2e/promo-final.spec.ts")).toBe(true);
    expect(selected.test("e2e/smoke.spec.ts")).toBe(false);
    expect(new RegExp(result.matrix[0].files).test("e2e/deployment.spec.ts")).toBe(true);
    expect(result.local).toBe(false);
    expect(result.builds).toBe(false);
    expect(selected.test("e2e/telegram-login.spec.ts")).toBe(false);
  });
  it("несколько ограниченных областей объединяются", () => {
    const result = classifyChanges(["src/features/seller/ui/sales/StatsCard.tsx", "e2e/catalog.spec.ts"]);
    expect(result.mode).toBe("scoped");
    expect(new RegExp(result.matrix[0].files).test("e2e/shop-settings.spec.ts")).toBe(true);
    expect(new RegExp(result.matrix[0].files).test("e2e/catalog.spec.ts")).toBe(true);
  });
});
