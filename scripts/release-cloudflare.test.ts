import { expect, it } from "vitest";
import { activeVersion, assertUploadedBindings, candidateVersion, releaseForVersion } from "./release-cloudflare";

const id = "11111111-1111-4111-8111-111111111111";
const sha = "a".repeat(40);
it("requires one fully deployed version and rejects split or missing traffic", () => {
  expect(activeVersion({ deployments: [{ versions: [{ version_id: id, percentage: 100 }] }] })).toBe(id);
  expect(() => activeVersion({ deployments: [{ versions: [{ version_id: id, percentage: 50 }] }] })).toThrow();
  expect(() => activeVersion({ deployments: [] })).toThrow();
});
it("rejects an uploaded version that points at a different database or undeclared binding", () => {
  const bindings = [
    { name: "APP_ENV", type: "plain_text", text: "production" },
    { name: "LOCAL_E2E", type: "plain_text", text: "0" },
    { name: "MEDIA_PUBLIC_URL", type: "plain_text", text: "https://media-stable.korzina.app" },
    { name: "PLATFORM", type: "d1", database_id: id },
    { name: "RESTORE_PLATFORM", type: "d1", database_id: "22222222-2222-4222-8222-222222222222" },
    ...["MEDIA", "MEDIA_PUBLIC", "BACKUPS", "RESTORE_MEDIA"].map((name, i) => ({
      name,
      type: "r2_bucket",
      bucket_name: [
        "korzina-stable-media",
        "korzina-stable-media-public",
        "korzina-stable-backups",
        "korzina-stable-restore-media",
      ][i],
    })),
    ...[
      "MEDIA_SIGNING_KEY",
      "BOOTSTRAP_TELEGRAM_CLIENT_ID",
      "ADDRESS_READ_TOKEN",
      "ENCRYPTION_KEY",
      "PLATFORM_ADMIN_TELEGRAM_IDS",
      "PLATFORM_BOT_TOKEN",
      "CLOUDFLARE_ANALYTICS_TOKEN",
    ].map((name) => ({ name, type: "secret_text" })),
    { name: "ASSETS", type: "assets" },
    { name: "IMAGES", type: "images" },
  ];
  const input = {
    bindings,
    exports: {
      Shop: { type: "durable-object", storage: "sqlite" },
      RestoreShop: { type: "durable-object", storage: "sqlite" },
    },
  };
  expect(() => assertUploadedBindings(input, id, "22222222-2222-4222-8222-222222222222")).not.toThrow();
  expect(() =>
    assertUploadedBindings(
      { ...input, bindings: [...bindings, { name: "OTHER", type: "secret_text" }] },
      id,
      "22222222-2222-4222-8222-222222222222",
    ),
  ).toThrow();
  expect(() =>
    assertUploadedBindings(input, "33333333-3333-4333-8333-333333333333", "22222222-2222-4222-8222-222222222222"),
  ).toThrow();
});
it("derives revision from version metadata and rejects untagged versions", () => {
  expect(releaseForVersion({ id, annotations: { "workers/tag": sha } }, id)).toEqual({ sha, version: id });
  expect(() => releaseForVersion({ id, annotations: {} }, id)).toThrow();
  expect(() =>
    releaseForVersion({ id: "22222222-2222-4222-8222-222222222222", annotations: { "workers/tag": sha } }, id),
  ).toThrow();
});
it("selects exactly one new immutable version with the candidate tag", () => {
  const version = { id, annotations: { "workers/tag": sha } };
  expect(candidateVersion([version], sha, [])).toBe(id);
  expect(() => candidateVersion([version], sha, [id])).toThrow();
  expect(() => candidateVersion([version, version], sha, [])).toThrow();
  expect(() => candidateVersion([version], "b".repeat(40), [])).toThrow();
});

it("accepts exact legacy bindings only for an existing deployment, never for a new candidate", () => {
  const legacy = {
    bindings: [
      { name: "APP_ENV", type: "plain_text", text: "production" },
      { name: "LOCAL_E2E", type: "plain_text", text: "0" },
      { name: "MEDIA_PUBLIC_URL", type: "plain_text", text: "https://media-stable.korzina.app" },
      { name: "PLATFORM", type: "d1", database_id: id },
      { name: "RESTORE_PLATFORM", type: "d1", database_id: "22222222-2222-4222-8222-222222222222" },
      ...["MEDIA", "MEDIA_PUBLIC", "BACKUPS", "RESTORE_MEDIA"].map((name, i) => ({
        name,
        type: "r2_bucket",
        bucket_name: [
          "korzina-stable-media",
          "korzina-stable-media-public",
          "korzina-stable-backups",
          "korzina-stable-restore-media",
        ][i],
      })),
      ...[
        "MEDIA_SIGNING_KEY",
        "BOOTSTRAP_TELEGRAM_CLIENT_ID",
        "ADDRESS_READ_TOKEN",
        "ENCRYPTION_KEY",
        "PLATFORM_ADMIN_TELEGRAM_IDS",
      ].map((name) => ({ name, type: "secret_text" })),
      { name: "ASSETS", type: "assets" },
      { name: "IMAGES", type: "images" },
    ],
    exports: {
      Shop: { type: "durable-object", storage: "sqlite" },
      RestoreShop: { type: "durable-object", storage: "sqlite" },
    },
  };
  const restore = "22222222-2222-4222-8222-222222222222";
  expect(() => assertUploadedBindings(legacy, id, restore)).toThrow();
  expect(() => assertUploadedBindings(legacy, id, restore, true)).not.toThrow();
  const partial = { ...legacy, bindings: [...legacy.bindings, { name: "PLATFORM_BOT_TOKEN", type: "secret_text" }] };
  expect(() => assertUploadedBindings(partial, id, restore, true)).toThrow();
});
