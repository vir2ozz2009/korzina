import { expect, it } from "vitest";
import {
  assertBootstrapResumeRouting,
  assertBootstrapRouting,
  assertMediaDomain,
  assertNoAutomaticBuilds,
  assertReleaseRouting,
} from "./release-routing";

const excluded = ["app", "admin", "lavka", "demo", "media.demo", "media-stable"];
const routes = () => [
  { pattern: "*.korzina.app/*", script: "korzina-stable" },
  { pattern: "console.korzina.app/*", script: "korzina-stable" },
  { pattern: "*.demo.korzina.app/*", script: null },
  ...excluded.map((name) => ({ pattern: `${name}.korzina.app/*`, script: null })),
];
const dns = () => [
  { name: "*.korzina.app", type: "AAAA", content: "100::", proxied: true },
  { name: "app.korzina.app", type: "CNAME" },
];
it("requires the wildcard and explicit no-worker exclusions for every other occupied name", () => {
  expect(() => assertReleaseRouting(dns(), routes(), [{ hostname: "app.korzina.app" }])).not.toThrow();
  expect(() =>
    assertReleaseRouting(
      dns(),
      routes().filter((r) => r.pattern !== "app.korzina.app/*"),
      [],
    ),
  ).toThrow();
  expect(() =>
    assertReleaseRouting(
      [...dns(), { name: "new.korzina.app", type: "A", content: "192.0.2.1", proxied: true }],
      routes(),
      [],
    ),
  ).toThrow();
  expect(() => assertReleaseRouting(dns(), routes(), [{ hostname: "external.korzina.app" }])).toThrow();
  expect(() => assertReleaseRouting([], routes(), [])).toThrow();
});
it("forbids an automatic build trigger on the stable Worker", () => {
  expect(() => assertNoAutomaticBuilds([])).not.toThrow();
  expect(() => assertNoAutomaticBuilds([{ trigger_name: "main" }])).toThrow();
  expect(() => assertNoAutomaticBuilds(null)).toThrow();
});
it("requires the stable public media domain to have active ownership and TLS", () => {
  const domain = { domain: "media-stable.korzina.app", enabled: true, status: { ownership: "active", ssl: "active" } };
  expect(() => assertMediaDomain(domain)).not.toThrow();
  expect(() => assertMediaDomain({ ...domain, status: { ...domain.status, ssl: "pending" } })).toThrow();
});

it("first setup cannot take over an existing console, wildcard DNS or matching route", () => {
  const dns = [{ name: "app.korzina.app", type: "CNAME" }];
  const routes = [{ pattern: "app.korzina.app/*", script: "foreign" }];
  expect(() => assertBootstrapRouting(dns, routes, [])).not.toThrow();
  expect(() => assertBootstrapRouting([...dns, { name: "console.korzina.app", type: "CNAME" }], routes, [])).toThrow();
  expect(() =>
    assertBootstrapRouting(dns, [...routes, { pattern: "*.korzina.app/*", script: "foreign" }], []),
  ).toThrow();
  expect(() => assertBootstrapRouting(dns, routes, [{ hostname: "console.korzina.app" }])).toThrow();
  expect(() => assertBootstrapRouting([...dns, { name: "*.korzina.app", type: "AAAA" }], routes, [])).toThrow();
});
it("bootstrap resume accepts only the console already assigned to the stable Worker", () => {
  const dns = [{ name: "console.korzina.app", type: "CNAME" }];
  const domains = [{ hostname: "console.korzina.app", service: "korzina-stable" }];
  expect(() => assertBootstrapResumeRouting(dns, [], domains)).not.toThrow();
  expect(() => assertBootstrapResumeRouting([], [], [])).not.toThrow();
  expect(() => assertBootstrapResumeRouting(dns, [], [{ ...domains[0], service: "foreign" }])).toThrow();
  expect(() => assertBootstrapResumeRouting(dns, [{ pattern: "*.korzina.app/*", script: "other" }], domains)).toThrow();
});
it("keeps existing exact routes for excluded services instead of replacing them", () => {
  const existing = routes().map((route) =>
    route.pattern === "app.korzina.app/*" ? { ...route, script: "lavka-platform" } : route,
  );
  expect(() => assertReleaseRouting(dns(), existing, [])).not.toThrow();
});
it("requires an active certificate covering the wildcard before accepting traffic", async () => {
  const { assertWildcardTls } = await import("./release-routing");
  expect(() => assertWildcardTls([{ status: "active", hosts: ["korzina.app", "*.korzina.app"] }])).not.toThrow();
  expect(() => assertWildcardTls([{ status: "pending_validation", hosts: ["*.korzina.app"] }])).toThrow();
  expect(() => assertWildcardTls([{ status: "active", hosts: ["demo.korzina.app"] }])).toThrow();
});
it.each(["*/*", "*korzina.app/*", "https://*.app/*"])(
  "rejects unaccounted broad route %s that can intercept the release",
  (pattern) => {
    expect(() => assertReleaseRouting(dns(), [...routes(), { pattern, script: "foreign" }], [])).toThrow();
  },
);
