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
  it("BL-29: две core-группы без потери, дублей или переноса прежнего покрытия", () => {
    const core = classifyChanges(["unknown.ts"]).matrix.filter(({ name }) => name.startsWith("core-"));
    expect(core.map(({ name }) => name)).toEqual(["core-catalog", "core-operations"]);
    const previous =
      /e2e\/(?!customer-|telegram-back-reload|promo-|purchase\.spec|telegram-login\.spec)[^/]+\.spec\.ts$/;
    for (const file of [...readdirSync("e2e"), "future-feature.spec.ts", "customer-future.spec.ts"]) {
      const path = `e2e/${file}`;
      expect(core.filter(({ files }) => new RegExp(files).test(path)).length, path).toBe(Number(previous.test(path)));
    }
    expect(new RegExp(core[0].files).test("e2e/smoke.spec.ts")).toBe(true);
    expect(new RegExp(core[1].files).test("e2e/made-to-order.spec.ts")).toBe(true);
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
