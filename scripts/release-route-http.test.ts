import { expect, it } from "vitest";
import { protectedHttpSnapshot } from "./release-route-http";

it("checks actual HTTPS behavior without following redirects or recording response bodies", async () => {
  const baseline = JSON.stringify({ traces: [{ host: "app.korzina.app" }, { host: "media-stable.korzina.app" }] });
  const calls: string[] = [];
  const result = await protectedHttpSnapshot(baseline, async (url, init) => {
    calls.push(String(url));
    expect(init?.redirect).toBe("manual");
    return new Response("dynamic private content", {
      status: 302,
      headers: { location: "https://app.korzina.app/login?nonce=secret", "content-type": "text/html" },
    });
  });
  expect(calls).toEqual(["https://app.korzina.app/", "https://media-stable.korzina.app/"]);
  expect(result).toEqual([
    { host: "app.korzina.app", status: 302, contentType: "text/html", location: "https://app.korzina.app/login" },
    {
      host: "media-stable.korzina.app",
      status: 302,
      contentType: "text/html",
      location: "https://app.korzina.app/login",
    },
  ]);
  await expect(protectedHttpSnapshot(baseline, async () => new Response("error", { status: 522 }))).rejects.toThrow();
  await expect(
    protectedHttpSnapshot(baseline, async () => {
      throw new Error("TLS failure");
    }),
  ).rejects.toThrow();
});
