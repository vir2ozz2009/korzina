import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

import { environmentResources } from "../server/platform/config";
import { assertDatabaseTarget, assertSetupOptions, platformTarget } from "./platform-target";

it("ветка не может применять миграции или команды к demo; preview выбирает отдельную D1", () => {
  expect(() => platformTarget(false, false, "task/F10")).toThrow("Demo D1 меняет только main");
  const demo = platformTarget(false, false, "main");
  const preview = platformTarget(false, true, "task/F10");
  expect(preview.name).toBe("korzina-preview-platform");
  expect(preview.id).not.toBe(demo.id);
  expect(environmentResources(true).media).toBe("korzina-preview-media");
  expect(environmentResources(true).publicMedia).toBe("korzina-preview-media-public");
  expect(environmentResources(true).publicOrigin).not.toContain("demo.korzina.app");
  expect(() => assertDatabaseTarget(["d1", "migrations", "apply", demo.id], preview.id)).toThrow();
  expect(() => assertDatabaseTarget(["d1", "raw", demo.id], preview.id)).toThrow();
  expect(() => assertDatabaseTarget(["d1", "migrations", "apply", preview.id], preview.id)).not.toThrow();
  expect(platformTarget(true, false, "task/F10")).toEqual(demo);
});

it("L2: prod имеет отдельную D1 и R2; seed/local/preview запрещены до любых изменений", () => {
  vi.stubEnv("STABLE_PLATFORM_D1_ID", "11111111-1111-4111-8111-111111111111");
  vi.stubEnv("STABLE_RESTORE_D1_ID", "22222222-2222-4222-8222-222222222222");
  const prod = platformTarget(false, false, "main", true);
  const resources = environmentResources(false, true);
  expect(prod.name).toBe("korzina-stable-platform");
  for (const preview of [false, true]) expect(prod.id).not.toBe(environmentResources(preview).database.id);
  expect(resources.media).toBe("korzina-stable-media");
  expect(resources.publicMedia).toBe("korzina-stable-media-public");
  expect(() => assertSetupOptions(false, false, true, true)).toThrow("seed запрещены");
  expect(() => assertSetupOptions(true, false, true, false)).toThrow();
  expect(() => assertSetupOptions(false, true, true, false)).toThrow();
  expect(() => platformTarget(false, false, "task/L2", true)).toThrow();
  expect(() => assertDatabaseTarget(["d1", "raw", environmentResources(false).database.id], prod.id)).toThrow();
  expect(() => assertSetupOptions(false, false, true, false)).not.toThrow();
});

it("RELEASE-SIMPLE использует новые ресурсы стабильного выпуска, а не удалённый prod target", () => {
  const stable = environmentResources(false, true);
  expect(stable.database.name).toBe("korzina-stable-platform");
  expect(stable.media).toBe("korzina-stable-media");
  expect(stable.publicMedia).toBe("korzina-stable-media-public");
  expect(stable.publicOrigin).toBe("https://media-stable.korzina.app");
});

it("stable D1 bindings требуют двух разных допустимых идентификаторов", async () => {
  const { stableD1Ids } = await import("../server/platform/config");
  expect(() => stableD1Ids({})).toThrow();
  const id = "11111111-1111-4111-8111-111111111111";
  expect(() => stableD1Ids({ STABLE_PLATFORM_D1_ID: id, STABLE_RESTORE_D1_ID: id })).toThrow();
  expect(
    stableD1Ids({ STABLE_PLATFORM_D1_ID: id, STABLE_RESTORE_D1_ID: "22222222-2222-4222-8222-222222222222" }),
  ).toEqual({ platform: id, restore: "22222222-2222-4222-8222-222222222222" });
});
