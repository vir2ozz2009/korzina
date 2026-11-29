// An isolated, authenticated catalog probe: no D1, R2, bot, or external fetch bindings.
import { exports } from "cloudflare:workers";
import { Shop as BaseShop } from "../../server/shop/Shop";

const shopIds = { a: "l1-training-a", b: "l1-training-b" } as const;
const coordinatorId = "l1-training-setup";

export class Shop extends BaseShop {
  claimSetup(): boolean {
    if (String(this.env.APP_ENV) !== "l1-drill" || !this.ctx.exports.Shop.idFromName(coordinatorId).equals(this.ctx.id))
      throw new Error("Wrong setup coordinator");
    return this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS l1_setup_lock (locked INTEGER NOT NULL)");
      if (this.ctx.storage.sql.exec("SELECT locked FROM l1_setup_lock LIMIT 1").toArray().length) return false;
      this.ctx.storage.sql.exec("INSERT INTO l1_setup_lock VALUES (1)");
      return true;
    });
  }
  async seedForLoad(id: string): Promise<void> {
    if (
      String(this.env.APP_ENV) !== "l1-drill" ||
      !Object.values(shopIds).includes(id as (typeof shopIds)[keyof typeof shopIds]) ||
      !this.ctx.exports.Shop.idFromName(id).equals(this.ctx.id)
    )
      throw new Error("Wrong load shop");
    await this.seedDemoCatalog(id);
    await this.ctx.storage.deleteAlarm();
  }
  override async alarm() {}
}

type LoadEnv = Env & { DRILL_TOKEN: string };
const stub = (id: string) => exports.Shop.get(exports.Shop.idFromName(id)) as unknown as DurableObjectStub<Shop>;

export default {
  async fetch(request: Request, env: LoadEnv): Promise<Response> {
    if (String(env.APP_ENV) !== "l1-drill" || !env.DRILL_TOKEN) return new Response(null, { status: 404 });
    const hash = async (value: string) =>
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
    const [actual, expected] = await Promise.all([
      hash(request.headers.get("Authorization") ?? ""),
      hash(`Bearer ${env.DRILL_TOKEN}`),
    ]);
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ actual[i];
    if (difference) return new Response(null, { status: 404 });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/auth-check" && !url.search)
      return Response.json({ ok: true, kind: "l1-auth-check" });
    if (request.method === "POST" && url.pathname === "/setup" && !url.search) {
      if (!(await stub(coordinatorId).claimSetup())) return new Response(null, { status: 409 });
      for (const id of Object.values(shopIds)) await stub(id).seedForLoad(id);
      return Response.json({ ok: true });
    }
    const name = url.searchParams.get("shop");
    if (
      request.method !== "GET" ||
      url.pathname !== "/catalog" ||
      (name !== "a" && name !== "b") ||
      [...url.searchParams].length !== 1
    )
      return new Response(null, { status: 404 });
    const id = shopIds[name];
    const metadata = encodeURIComponent(
      JSON.stringify({ id, slug: "test", name: "Test", status: "active", plan: "base", createdAt: 0 }),
    );
    return stub(id).fetch(
      new Request("https://internal/api/catalog/live?ids=sku-01", { headers: { "x-korzina-shop": metadata } }),
    );
  },
};
