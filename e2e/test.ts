import { type Browser, type BrowserContext, test as base, type Response } from "@playwright/test";

export * from "@playwright/test";

function checkAsset(response: Response) {
  if (
    /^\/assets\/.*\.js$/.test(new URL(response.url()).pathname) &&
    /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers()["content-type"] ?? "")
  ) {
    // An uncaught listener error is attributed by Playwright to the active test
    // immediately, including while a scenario is awaiting a selector.
    throw new Error(`ИНФРАСТРУКТУРА: ассет не опубликован: ${response.url()} (HTTP ${response.status()})`);
  }
}

export const test = base.extend({
  browser: [
    async ({ browser }, use) => {
      const guarded = new WeakSet<BrowserContext>();
      const guard = (context: BrowserContext) => {
        if (!guarded.has(context)) {
          guarded.add(context);
          context.on("response", checkAsset);
        }
        return context;
      };
      await use(
        new Proxy(browser, {
          get(target, property) {
            if (property === "newContext")
              return async (...args: Parameters<Browser["newContext"]>) => guard(await target.newContext(...args));
            if (property === "newPage")
              return async (...args: Parameters<Browser["newPage"]>) => {
                const page = await target.newPage(...args);
                guard(page.context());
                return page;
              };
            const value = Reflect.get(target, property);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }),
      );
    },
    { scope: "worker" },
  ],
});
